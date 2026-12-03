import React, { useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { isDateInCycle } from '../utils/accounting';
import { formatDualDateHeader, formatNumber, parseDateISO } from '../utils/hijri';

export const PrintableStatement: React.FC = () => {
  const {
    prefs,
    accounts,
    categories,
    transactions,
    bnplPlans,
    activeCycle,
    cycleMetrics,
    trueNetWorth,
  } = useFinance();

  const isAr = prefs.language === 'ar';
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const startDual = useMemo(
    () => formatDualDateHeader(parseDateISO(activeCycle.startDateISO), prefs.language, prefs.numeralStyle),
    [activeCycle.startDateISO, prefs.language, prefs.numeralStyle]
  );
  const endDual = useMemo(
    () => formatDualDateHeader(parseDateISO(activeCycle.endDateISO), prefs.language, prefs.numeralStyle),
    [activeCycle.endDateISO, prefs.language, prefs.numeralStyle]
  );

  const cycleTxs = useMemo(
    () =>
      transactions
        .filter((tx) => isDateInCycle(tx.dateISO, activeCycle))
        .sort((a, b) =>
          b.dateISO === a.dateISO
            ? b.createdAt.localeCompare(a.createdAt)
            : b.dateISO.localeCompare(a.dateISO)
        ),
    [transactions, activeCycle]
  );

  const categoryRows = useMemo(
    () =>
      Object.entries(cycleMetrics.categoryNetSpendSAR)
        .filter(([, amt]) => amt > 0)
        .sort((a, b) => b[1] - a[1]),
    [cycleMetrics.categoryNetSpendSAR]
  );

  const activeBnpl = useMemo(
    () => bnplPlans.filter((p) => p.active && p.paidInstallments < p.installmentCount),
    [bnplPlans]
  );

  const fmtSar = (val: number) =>
    `${formatNumber(val, prefs.language, prefs.numeralStyle, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${isAr ? 'ر.س' : 'SAR'}`;

  return (
    <div
      className="print-only"
      dir={isAr ? 'rtl' : 'ltr'}
      lang={prefs.language}
      aria-hidden="true"
    >
      {/* Header */}
      <header className="mb-6 border-b border-neutral-300 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-black">
              {t(prefs.language, 'statementTitle')}
            </h1>
            <p className="mt-1 text-xs text-neutral-600">
              {t(prefs.language, 'statementCycleRange')}:{' '}
              <span dir="ltr" className="inline-block font-semibold text-black">
                {activeCycle.startDateISO} → {activeCycle.endDateISO}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-neutral-600">
              {startDual.hijri} — {endDual.hijri}
            </p>
          </div>
          <div className="shrink-0 text-end text-xs text-neutral-500">
            <div className="font-bold text-black">{t(prefs.language, 'appName')}</div>
            <div dir="ltr" className="whitespace-nowrap tabular-nums">
              {new Date().toISOString().slice(0, 10)}
            </div>
          </div>
        </div>
      </header>

      {/* Summary Grid */}
      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-neutral-300 p-3">
          <div className="text-[11px] text-neutral-600">{t(prefs.language, 'cycleIncome')}</div>
          <div className="mt-1 text-sm font-bold text-black tabular-nums sm:text-base">
            {fmtSar(cycleMetrics.cycleIncomeSAR)}
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-neutral-300 p-3">
          <div className="text-[11px] text-neutral-600">{t(prefs.language, 'cycleExpense')}</div>
          <div className="mt-1 text-sm font-bold text-black tabular-nums sm:text-base">
            {fmtSar(cycleMetrics.netExpensesSAR)}
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-neutral-300 p-3">
          <div className="text-[11px] text-neutral-600">{t(prefs.language, 'savingsRate')}</div>
          <div className="mt-1 text-sm font-bold text-black tabular-nums sm:text-base">
            {formatNumber(cycleMetrics.savingsRatePercent, prefs.language, prefs.numeralStyle, {
              maximumFractionDigits: 0,
            })}
            %
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-neutral-300 p-3">
          <div className="text-[11px] text-neutral-600">{t(prefs.language, 'trueNetWorthTitle')}</div>
          <div className="mt-1 text-sm font-bold text-black tabular-nums sm:text-base">
            {fmtSar(trueNetWorth.trueNetWorthSAR)}
          </div>
        </div>
      </section>

      {/* Category Table */}
      <section className="mb-6">
        <h2 className="mb-2 text-sm font-bold text-black">
          {t(prefs.language, 'topSpendingCategories')}
        </h2>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-400 text-neutral-700">
              <th className="py-1.5 text-start font-semibold">{t(prefs.language, 'category')}</th>
              <th className="py-1.5 text-end font-semibold">{t(prefs.language, 'amount')}</th>
              <th className="py-1.5 text-end font-semibold">%</th>
            </tr>
          </thead>
          <tbody>
            {categoryRows.map(([catId, amount]) => {
              const cat = catMap.get(catId);
              const pct =
                cycleMetrics.netExpensesSAR > 0
                  ? Math.round((amount / cycleMetrics.netExpensesSAR) * 100)
                  : 0;
              return (
                <tr key={catId} className="border-b border-neutral-200">
                  <td className="py-1.5 font-medium text-black">
                    {cat ? (isAr ? cat.nameAr : cat.nameEn) : catId}
                  </td>
                  <td className="py-1.5 text-end font-semibold text-black tabular-nums">
                    {fmtSar(amount)}
                  </td>
                  <td className="py-1.5 text-end text-neutral-700 tabular-nums">{pct}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Active BNPL Commitments */}
      {activeBnpl.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-bold text-black">
            {t(prefs.language, 'statementActiveBnpl')}
          </h2>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-400 text-neutral-700">
                <th className="py-1.5 text-start font-semibold">{t(prefs.language, 'merchant')}</th>
                <th className="py-1.5 text-start font-semibold">{t(prefs.language, 'bnplProvider')}</th>
                <th className="py-1.5 text-start font-semibold">{t(prefs.language, 'bnplNextDue')}</th>
                <th className="py-1.5 text-end font-semibold">{t(prefs.language, 'amount')}</th>
              </tr>
            </thead>
            <tbody>
              {activeBnpl.map((plan) => {
                const rem = (plan.installmentCount - plan.paidInstallments) * plan.installmentAmount;
                return (
                  <tr key={plan.id} className="border-b border-neutral-200">
                    <td className="py-1.5 font-medium text-black">{plan.merchant}</td>
                    <td className="py-1.5 text-neutral-700">{plan.provider.toUpperCase()}</td>
                    <td className="py-1.5 whitespace-nowrap text-neutral-700" dir="ltr">
                      {plan.nextDueDateISO} ({plan.paidInstallments}/{plan.installmentCount})
                    </td>
                    <td className="py-1.5 text-end font-semibold text-black tabular-nums">
                      {fmtSar(rem)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* Transaction Ledger */}
      <section>
        <h2 className="mb-2 text-sm font-bold text-black">
          {t(prefs.language, 'statementLedger')} ({cycleTxs.length})
        </h2>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-400 text-neutral-700">
              <th className="py-1.5 text-start font-semibold">{t(prefs.language, 'date')}</th>
              <th className="py-1.5 text-start font-semibold">{t(prefs.language, 'merchant')}</th>
              <th className="py-1.5 text-start font-semibold">{t(prefs.language, 'category')}</th>
              <th className="py-1.5 text-start font-semibold">{t(prefs.language, 'account')}</th>
              <th className="py-1.5 text-end font-semibold">{t(prefs.language, 'amount')}</th>
            </tr>
          </thead>
          <tbody>
            {cycleTxs.map((tx) => {
              const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
              const acc = accMap.get(tx.accountId);
              const signed = tx.type === 'expense' ? -tx.amount : tx.amount;
              return (
                <tr key={tx.id} className="border-b border-neutral-200">
                  <td className="py-1.5 whitespace-nowrap text-neutral-700 tabular-nums" dir="ltr">
                    {tx.dateISO}
                  </td>
                  <td className="py-1.5 font-medium text-black">
                    {tx.merchant || (cat ? (isAr ? cat.nameAr : cat.nameEn) : tx.type)}
                  </td>
                  <td className="py-1.5 text-neutral-700">
                    {cat ? (isAr ? cat.nameAr : cat.nameEn) : '—'}
                  </td>
                  <td className="py-1.5 text-neutral-700">
                    {acc ? (isAr ? acc.name : acc.nameEn) : '—'}
                  </td>
                  <td className="py-1.5 text-end font-semibold text-black tabular-nums">
                    {signed > 0 ? '+' : ''}
                    {fmtSar(signed)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
};
