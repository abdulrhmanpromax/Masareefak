import React from 'react';
import { Check, ChevronRight, Paperclip } from 'lucide-react';
import type { Account, Category, Transaction } from '../types/finance';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { CategoryIcon } from './CategoryIcon';
import { CurrencyAmount } from './CurrencyAmount';

interface TransactionRowProps {
  tx: Transaction;
  category?: Category;
  account?: Account;
  toAccount?: Account;
  onSelect: (tx: Transaction) => void;
  showDate?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
}

const TransactionRowInner: React.FC<TransactionRowProps> = ({
  tx,
  category,
  account,
  toAccount,
  onSelect,
  showDate = false,
  selectable = false,
  selected = false,
  onToggleSelect,
}) => {
  const { prefs } = useFinance();
  const isAr = prefs.language === 'ar';

  const isExpense = tx.type === 'expense';
  const isIncome = tx.type === 'income';
  const isTransfer = tx.type === 'transfer';
  const isRefund = tx.type === 'refund';
  const isAdjustment = tx.type === 'adjustment';

  const iconName = isTransfer
    ? 'ArrowLeftRight'
    : isRefund
      ? 'RotateCcw'
      : isAdjustment
        ? 'Scale'
        : category?.icon || 'Tag';

  const iconColor = isTransfer
    ? 'var(--tint-blue)'
    : isRefund
      ? 'var(--tint-green)'
      : isAdjustment
        ? 'var(--tint-orange)'
        : category?.color || 'var(--tint-blue)';

  const primaryTitle =
    tx.merchant ||
    (isTransfer && account && toAccount
      ? `${isAr ? account.name : account.nameEn} ← ${isAr ? toAccount.name : toAccount.nameEn}`
      : category
        ? isAr
          ? category.nameAr
          : category.nameEn
        : t(prefs.language, isRefund ? 'typeRefund' : isAdjustment ? 'typeAdjustment' : 'typeExpense'));

  const subtitleParts: string[] = [];
  if (tx.splits && tx.splits.length > 0) {
    subtitleParts.push(
      isAr
        ? `فاتورة مقسّمة (${tx.splits.length})`
        : `Split (${tx.splits.length})`
    );
  } else if (category && tx.merchant) {
    subtitleParts.push(isAr ? category.nameAr : category.nameEn);
  } else if (isTransfer) {
    subtitleParts.push(t(prefs.language, 'typeTransfer'));
  } else if (isRefund) {
    subtitleParts.push(t(prefs.language, 'typeRefund'));
  } else if (isAdjustment) {
    subtitleParts.push(t(prefs.language, 'typeAdjustment'));
  }

  if (account) {
    if (isTransfer && toAccount) {
      subtitleParts.push(
        `${isAr ? account.name : account.nameEn} → ${isAr ? toAccount.name : toAccount.nameEn}`
      );
    } else {
      subtitleParts.push(isAr ? account.name : account.nameEn);
    }
  }

  if (showDate) {
    subtitleParts.push(tx.dateISO);
  }

  if (tx.importance && isExpense) {
    const impKey =
      tx.importance === 'essential'
        ? 'impEssential'
        : tx.importance === 'non_essential'
          ? 'impNonEssential'
          : 'impNormal';
    subtitleParts.push(t(prefs.language, impKey));
  }

  const displayAmount = isExpense ? -tx.amount : tx.amount;
  const amountColorClass = isExpense
    ? 'text-[var(--label-primary)]'
    : isIncome || isRefund
      ? 'text-[var(--tint-green)]'
      : isTransfer
        ? 'text-[var(--tint-blue)]'
        : 'text-[var(--tint-orange)]';

  return (
    <button
      type="button"
      onClick={() => (selectable && onToggleSelect ? onToggleSelect(tx.id) : onSelect(tx))}
      className={`flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-start transition-colors hover:bg-[var(--bg-grouped)]/60 active:bg-[var(--bg-tertiary)]/50 ${
        selectable && selected ? 'bg-[var(--tint-blue)]/8' : ''
      }`}
      aria-label={`${primaryTitle} ${displayAmount} ${tx.currency}`}
      aria-pressed={selectable ? selected : undefined}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {selectable && (
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
              selected
                ? 'border-[var(--tint-blue)] bg-[var(--tint-blue)] text-white'
                : 'border-[var(--label-secondary)] bg-transparent'
            }`}
            aria-hidden="true"
          >
            {selected && <Check size={14} strokeWidth={3} />}
          </span>
        )}
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          style={{
            backgroundColor: `color-mix(in srgb, ${iconColor} 14%, transparent)`,
            color: iconColor,
          }}
        >
          <CategoryIcon name={iconName} size={18} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-1.5">
            <span className="text-[15px] font-semibold leading-snug text-[var(--label-primary)]">
              {primaryTitle}
            </span>
            {tx.receiptBlobId && (
              <Paperclip
                size={13}
                className="mt-1 shrink-0 text-[var(--tint-blue)]"
                aria-label={t(prefs.language, 'receiptAttached')}
              />
            )}
          </div>
          <div className="mt-0.5 text-xs leading-snug text-[var(--label-secondary)]">
            {subtitleParts.join(' · ')}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <CurrencyAmount
          amount={displayAmount}
          currency={tx.currency}
          lang={prefs.language}
          numeralStyle={prefs.numeralStyle}
          currencyDisplayMode={prefs.currencyDisplayMode}
          privacyMasked={prefs.privacyMasked}
          showSign={isIncome || isRefund || isAdjustment}
          className={`text-[15px] font-semibold ${amountColorClass}`}
        />
        {!selectable && (
          <ChevronRight
            size={16}
            className="text-[var(--label-secondary)] opacity-50 rtl:-scale-x-100"
            aria-hidden="true"
          />
        )}
      </div>
    </button>
  );
};

export const TransactionRow = React.memo(TransactionRowInner);
