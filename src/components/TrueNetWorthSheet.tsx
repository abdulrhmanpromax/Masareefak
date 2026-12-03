import React from 'react';
import { Scale, TrendingDown, TrendingUp, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { CurrencyAmount } from './CurrencyAmount';

interface TrueNetWorthCardProps {
  compact?: boolean;
}

export const TrueNetWorthCard: React.FC<TrueNetWorthCardProps> = ({ compact = false }) => {
  const { prefs, trueNetWorth } = useFinance();

  const assetRows = [
    { key: 'nwLiquidBank', value: trueNetWorth.liquidCashAndBankSAR },
    { key: 'nwSavings', value: trueNetWorth.savingsAccountsSAR },
    { key: 'nwGold', value: trueNetWorth.goldValueSAR },
    { key: 'nwLent', value: trueNetWorth.moneyLentSAR },
  ] as const;

  const liabilityRows = [
    { key: 'nwCreditCards', value: trueNetWorth.creditCardDebtSAR },
    { key: 'nwBnpl', value: trueNetWorth.activeBnplRemainingSAR },
    { key: 'nwBorrowed', value: trueNetWorth.moneyBorrowedSAR },
  ] as const;

  const isPositive = trueNetWorth.trueNetWorthSAR >= 0;

  return (
    <section
      aria-label={t(prefs.language, 'trueNetWorthTitle')}
      className={compact ? 'space-y-4' : 'ios-card space-y-4 rounded-3xl p-5'}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          {!compact && (
            <div className="text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'trueNetWorthTitle')}
            </div>
          )}
          <div className={compact ? '' : 'mt-1'}>
            <CurrencyAmount
              amount={trueNetWorth.trueNetWorthSAR}
              currency="SAR"
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              privacyMasked={prefs.privacyMasked}
              className={`text-3xl font-bold ${
                isPositive ? 'text-[var(--label-primary)]' : 'text-[var(--tint-red)]'
              }`}
            />
          </div>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--tint-blue)]/12 text-[var(--tint-blue)]">
          <Scale size={20} aria-hidden="true" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Assets */}
        <div className="rounded-2xl bg-[var(--bg-grouped)] p-3.5">
          <div className="ios-hairline-b mb-2.5 flex items-center justify-between pb-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--tint-green)]">
              <TrendingUp size={15} aria-hidden="true" />
              <span>{t(prefs.language, 'assetsSection')}</span>
            </span>
            <CurrencyAmount
              amount={trueNetWorth.totalAssetsSAR}
              currency="SAR"
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              privacyMasked={prefs.privacyMasked}
              decimals={0}
              className="text-sm font-bold text-[var(--tint-green)]"
            />
          </div>
          <div className="space-y-2">
            {assetRows.map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--label-secondary)]">
                  {t(prefs.language, row.key)}
                </span>
                <CurrencyAmount
                  amount={row.value}
                  currency="SAR"
                  lang={prefs.language}
                  numeralStyle={prefs.numeralStyle}
                  currencyDisplayMode={prefs.currencyDisplayMode}
                  privacyMasked={prefs.privacyMasked}
                  decimals={0}
                  className="font-semibold text-[var(--label-primary)]"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Liabilities */}
        <div className="rounded-2xl bg-[var(--bg-grouped)] p-3.5">
          <div className="ios-hairline-b mb-2.5 flex items-center justify-between pb-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--tint-red)]">
              <TrendingDown size={15} aria-hidden="true" />
              <span>{t(prefs.language, 'liabilitiesSection')}</span>
            </span>
            <CurrencyAmount
              amount={trueNetWorth.totalLiabilitiesSAR}
              currency="SAR"
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              privacyMasked={prefs.privacyMasked}
              decimals={0}
              className="text-sm font-bold text-[var(--tint-red)]"
            />
          </div>
          <div className="space-y-2">
            {liabilityRows.map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--label-secondary)]">
                  {t(prefs.language, row.key)}
                </span>
                <CurrencyAmount
                  amount={row.value}
                  currency="SAR"
                  lang={prefs.language}
                  numeralStyle={prefs.numeralStyle}
                  currencyDisplayMode={prefs.currencyDisplayMode}
                  privacyMasked={prefs.privacyMasked}
                  decimals={0}
                  className="font-semibold text-[var(--label-primary)]"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

interface TrueNetWorthModalProps {
  open: boolean;
  onClose: () => void;
}

export const TrueNetWorthModal: React.FC<TrueNetWorthModalProps> = ({ open, onClose }) => {
  const { prefs } = useFinance();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(prefs.language, 'trueNetWorthTitle')}
      onClick={onClose}
    >
      <div
        className="ios-elevated pb-safe w-full max-w-lg rounded-t-3xl p-5 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--label-primary)]">
            {t(prefs.language, 'trueNetWorthTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(prefs.language, 'close')}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--label-secondary)] hover:bg-[var(--bg-tertiary)]/50"
          >
            <X size={20} />
          </button>
        </div>

        <TrueNetWorthCard compact />

        <button
          type="button"
          onClick={onClose}
          className="mt-4 min-h-[46px] w-full rounded-2xl bg-[var(--tint-blue)] text-sm font-bold text-white"
        >
          {t(prefs.language, 'done')}
        </button>
      </div>
    </div>
  );
};
