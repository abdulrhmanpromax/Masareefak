import React from 'react';
import { X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { formatNumber } from '../utils/hijri';
import { CurrencyAmount } from './CurrencyAmount';

interface SafeToSpendSheetProps {
  open: boolean;
  onClose: () => void;
}

export const SafeToSpendSheet: React.FC<SafeToSpendSheetProps> = ({ open, onClose }) => {
  const { prefs, safeToSpend, settings } = useFinance();
  if (!open) return null;

  const rows: Array<{
    label: string;
    amount: number;
    sign?: 'plus' | 'minus' | 'equal';
    accent?: string;
  }> = [
    {
      label: t(prefs.language, 'formulaCycleTarget'),
      amount: safeToSpend.cycleTargetSAR,
      accent: 'text-[var(--label-primary)]',
    },
    {
      label: t(prefs.language, 'formulaUpcomingBills'),
      amount: -safeToSpend.upcomingBillsAndBnplSAR,
      accent: 'text-[var(--tint-orange)]',
    },
    {
      label: t(prefs.language, 'formulaNetCycleExpenses'),
      amount: -safeToSpend.netCycleExpensesSAR,
      accent: 'text-[var(--tint-red)]',
    },
    {
      label: t(prefs.language, 'formulaRemainingBudget'),
      amount: safeToSpend.remainingCycleBudgetSAR,
      accent: 'text-[var(--tint-blue)]',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t(prefs.language, 'safeToSpendBreakdownTitle')}
      onClick={onClose}
    >
      <div
        className="ios-elevated w-full max-w-md overflow-hidden rounded-3xl pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ios-hairline-b flex items-center justify-between px-5 py-4">
          <h2 className="text-base font-bold text-[var(--label-primary)]">
            {t(prefs.language, 'safeToSpendBreakdownTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(prefs.language, 'close')}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--label-secondary)] hover:bg-[var(--bg-tertiary)]/50"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-2xl bg-[var(--bg-grouped)] p-4">
            <div className="text-xs text-[var(--label-secondary)]">
              {t(prefs.language, 'paydayCycleLabel')}: {safeToSpend.cycle.startDateISO} —{' '}
              {safeToSpend.cycle.endDateISO}
            </div>
            <div className="mt-3 divide-y divide-[var(--separator)]">
              {rows.map((r) => (
                <div
                  key={r.label}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <span className="text-[var(--label-secondary)]">{r.label}</span>
                  <CurrencyAmount
                    amount={r.amount}
                    currency="SAR"
                    lang={prefs.language}
                    numeralStyle={prefs.numeralStyle}
                    currencyDisplayMode={prefs.currencyDisplayMode}
                    privacyMasked={prefs.privacyMasked}
                    className={`font-semibold ${r.accent}`}
                  />
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="text-[var(--label-secondary)]">
                  {t(prefs.language, 'formulaRemainingDays', {
                    day: formatNumber(
                      settings.paydayOfMonth,
                      prefs.language,
                      prefs.numeralStyle,
                      { maximumFractionDigits: 0 }
                    ),
                  })}
                </span>
                <span className="font-semibold text-[var(--label-primary)] tabular-nums">
                  ÷{' '}
                  {formatNumber(
                    safeToSpend.remainingDays,
                    prefs.language,
                    prefs.numeralStyle,
                    { maximumFractionDigits: 0 }
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-[var(--tint-blue)]/10 px-4 py-3.5">
            <span className="text-sm font-semibold text-[var(--tint-blue)]">
              {t(prefs.language, 'formulaDailySafe')}
            </span>
            <CurrencyAmount
              amount={safeToSpend.safeToSpendTodaySAR}
              currency="SAR"
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              privacyMasked={prefs.privacyMasked}
              className="text-xl font-bold text-[var(--tint-blue)]"
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] w-full rounded-2xl bg-[var(--tint-blue)] text-sm font-semibold text-white"
          >
            {t(prefs.language, 'done')}
          </button>
        </div>
      </div>
    </div>
  );
};
