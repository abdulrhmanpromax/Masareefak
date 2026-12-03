import React, { useEffect, useState } from 'react';
import { Copy, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import type { Transaction } from '../types/finance';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { CurrencyAmount } from './CurrencyAmount';
import { ReceiptLightboxModal, ReceiptThumbnail } from './ReceiptViewerModal';

interface TransactionActionSheetProps {
  transaction: Transaction | null;
  onClose: () => void;
  onEdit: (tx: Transaction) => void;
}

export const TransactionActionSheet: React.FC<TransactionActionSheetProps> = ({
  transaction,
  onClose,
  onEdit,
}) => {
  const {
    prefs,
    accounts,
    categories,
    deleteTransaction,
    duplicateTransaction,
    logRefundForTransaction,
  } = useFinance();
  const [refundMode, setRefundMode] = useState(false);
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setLightboxOpen(false);
    setRefundMode(false);
  }, [transaction?.id]);

  if (!transaction) return null;

  const isAr = prefs.language === 'ar';
  const account = accounts.find((a) => a.id === transaction.accountId);
  const category = transaction.categoryId
    ? categories.find((c) => c.id === transaction.categoryId)
    : undefined;

  const handleOpenRefund = () => {
    setRefundAmountInput(String(transaction.amount));
    setRefundMode(true);
  };

  const handleConfirmRefund = async () => {
    const val = parseFloat(refundAmountInput);
    if (!Number.isFinite(val) || val <= 0) return;
    await logRefundForTransaction(transaction, Math.min(val, transaction.amount));
    setRefundMode(false);
    onClose();
  };

  const handleDuplicate = async () => {
    await duplicateTransaction(transaction);
    onClose();
  };

  const handleDelete = async () => {
    await deleteTransaction(transaction.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={transaction.merchant || t(prefs.language, 'editTransactionTitle')}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md space-y-2.5 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ios-elevated overflow-hidden rounded-3xl">
          {/* Header summary */}
          <div className="ios-hairline-b flex items-start justify-between gap-3 px-5 py-4">
            <div className="min-w-0">
              <div className="truncate text-base font-bold text-[var(--label-primary)]">
                {transaction.merchant ||
                  (category
                    ? isAr
                      ? category.nameAr
                      : category.nameEn
                    : t(prefs.language, 'typeExpense'))}
              </div>
              <div className="mt-1 text-xs text-[var(--label-secondary)]">
                {transaction.dateISO}
                {account ? ` · ${isAr ? account.name : account.nameEn}` : ''}
                {transaction.note ? ` · ${transaction.note}` : ''}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <CurrencyAmount
                amount={transaction.type === 'expense' ? -transaction.amount : transaction.amount}
                currency={transaction.currency}
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                className="text-base font-bold text-[var(--label-primary)]"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label={t(prefs.language, 'close')}
                className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--label-secondary)] hover:bg-[var(--bg-tertiary)]/50"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {transaction.receiptBlobId && !refundMode && (
            <div className="ios-hairline-b px-4 py-3">
              <ReceiptThumbnail
                receiptBlobId={transaction.receiptBlobId}
                onOpen={() => setLightboxOpen(true)}
              />
            </div>
          )}

          {refundMode ? (
            <div className="space-y-4 p-5">
              <label className="block text-sm font-medium text-[var(--label-primary)]">
                {t(prefs.language, 'logRefund')} ({transaction.currency})
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  max={transaction.amount}
                  value={refundAmountInput}
                  onChange={(e) => setRefundAmountInput(e.target.value)}
                  className="mt-2 min-h-[46px] w-full rounded-2xl bg-[var(--bg-grouped)] px-4 text-base font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRefundMode(false)}
                  className="min-h-[46px] flex-1 rounded-2xl bg-[var(--bg-tertiary)] text-sm font-semibold text-[var(--label-primary)]"
                >
                  {t(prefs.language, 'cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRefund}
                  className="min-h-[46px] flex-1 rounded-2xl bg-[var(--tint-green)] text-sm font-semibold text-white"
                >
                  {t(prefs.language, 'confirm')}
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[var(--separator)]">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(transaction);
                }}
                className="flex min-h-[52px] w-full items-center gap-3 px-5 text-start text-[15px] font-medium text-[var(--tint-blue)] active:bg-[var(--bg-tertiary)]/40"
              >
                <Pencil size={18} aria-hidden="true" />
                <span>{t(prefs.language, 'edit')}</span>
              </button>

              {transaction.type === 'expense' && (
                <button
                  type="button"
                  onClick={handleOpenRefund}
                  className="flex min-h-[52px] w-full items-center gap-3 px-5 text-start text-[15px] font-medium text-[var(--tint-green)] active:bg-[var(--bg-tertiary)]/40"
                >
                  <RotateCcw size={18} aria-hidden="true" />
                  <span>{t(prefs.language, 'logRefund')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDuplicate}
                className="flex min-h-[52px] w-full items-center gap-3 px-5 text-start text-[15px] font-medium text-[var(--label-primary)] active:bg-[var(--bg-tertiary)]/40"
              >
                <Copy size={18} aria-hidden="true" />
                <span>{t(prefs.language, 'duplicate')}</span>
              </button>

              <button
                type="button"
                onClick={handleDelete}
                className="flex min-h-[52px] w-full items-center gap-3 px-5 text-start text-[15px] font-semibold text-[var(--tint-red)] active:bg-[var(--bg-tertiary)]/40"
              >
                <Trash2 size={18} aria-hidden="true" />
                <span>{t(prefs.language, 'delete')}</span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="ios-elevated min-h-[52px] w-full rounded-2xl text-[15px] font-semibold text-[var(--tint-blue)]"
        >
          {t(prefs.language, 'cancel')}
        </button>
      </div>

      {lightboxOpen && transaction.receiptBlobId && (
        <ReceiptLightboxModal
          receiptBlobId={transaction.receiptBlobId}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  );
};
