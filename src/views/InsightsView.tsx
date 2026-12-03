import React, { useMemo, useState } from 'react';
import { FileDown, Printer, Repeat } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { formatNumber } from '../utils/hijri';
import { exportFinancialReportPdf } from '../utils/pdfExport';
import {
  computeCategorySpendFromTransactions,
  computeHabitFrequency,
  computeImportanceBreakdown,
  computeLastSixCyclesBars,
  computeMonthOverMonthCategories,
  getTransactionsForInsightsRange,
  type InsightsRange,
} from '../utils/planning';
import { CategoryIcon } from '../components/CategoryIcon';
import { CurrencyAmount } from '../components/CurrencyAmount';
import {
  InteractiveCategoryDonut,
  SixCycleIncomeExpenseChart,
  WhatIfSavingsSimulator,
  ZakatGoldCalculator,
} from '../components/InsightsCharts';
import { TrueNetWorthCard } from '../components/TrueNetWorthSheet';

export const InsightsView: React.FC = () => {
  const {
    prefs,
    settings,
    accounts,
    accountBalances,
    wealth,
    categories,
    transactions,
    cycleMetrics,
    safeToSpend,
    showNotice,
  } = useFinance();

  const [range, setRange] = useState<InsightsRange>('current');
  const [exporting, setExporting] = useState(false);

  const isAr = prefs.language === 'ar';
  const today = useMemo(() => new Date(), []);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const periodData = useMemo(
    () => getTransactionsForInsightsRange(transactions, today, settings.paydayOfMonth, range),
    [transactions, today, settings.paydayOfMonth, range]
  );

  const periodCategorySpend = useMemo(
    () => computeCategorySpendFromTransactions(periodData.transactions, transactions),
    [periodData.transactions, transactions]
  );

  const sixCycleBars = useMemo(
    () => computeLastSixCyclesBars(transactions, today, settings.paydayOfMonth),
    [transactions, today, settings.paydayOfMonth]
  );

  const momRows = useMemo(
    () => computeMonthOverMonthCategories(transactions, today, settings.paydayOfMonth),
    [transactions, today, settings.paydayOfMonth]
  );

  const habits = useMemo(
    () => computeHabitFrequency(periodData.transactions),
    [periodData.transactions]
  );

  const importance = useMemo(
    () => computeImportanceBreakdown(periodData.transactions),
    [periodData.transactions]
  );

  const currentMonthlySavings = Math.max(
    0,
    cycleMetrics.cycleIncomeSAR - cycleMetrics.netExpensesSAR
  );

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportFinancialReportPdf({
        lang: prefs.language,
        numeralStyle: prefs.numeralStyle,
        accounts,
        balances: accountBalances,
        wealth,
        cycleMetrics,
        safeToSpend,
        transactions,
        categories,
      });
      showNotice(t('ar', 'exportPdfReady'), t('en', 'exportPdfReady'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Cycle Switcher + Offline PDF Export */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label={t(prefs.language, 'tabInsights')}
          className="grid w-full grid-cols-3 gap-1 rounded-2xl bg-[var(--bg-tertiary)]/55 p-1 sm:max-w-md sm:flex-1"
        >
          {(
            [
              ['current', 'rangeCurrent'],
              ['previous', 'rangePrevious'],
              ['last3', 'rangeLast3'],
            ] as const
          ).map(([key, labelKey]) => {
            const active = range === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRange(key)}
                className={`min-h-[40px] rounded-xl px-2 text-xs font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--bg-card)] text-[var(--tint-blue)] shadow-xs'
                    : 'text-[var(--label-secondary)]'
                }`}
              >
                {t(prefs.language, labelKey)}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-card)] px-3 py-2 text-center text-xs font-bold leading-tight text-[var(--tint-blue)] ring-1 ring-[var(--separator)] transition-opacity active:opacity-85"
          >
            <Printer size={15} className="shrink-0" aria-hidden="true" />
            <span>{t(prefs.language, 'printMonthlyStatement')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[var(--tint-blue)] px-3 py-2 text-center text-xs font-bold leading-tight text-white transition-opacity active:opacity-85"
          >
            <FileDown size={15} className="shrink-0" aria-hidden="true" />
            <span>{t(prefs.language, 'exportPdfReport')}</span>
          </button>
        </div>
      </div>

      {/* True Net Worth Breakdown Card */}
      <TrueNetWorthCard />

      {/* Native SVG Interactive Donut + 6-Cycle Bar Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <InteractiveCategoryDonut
          categorySpend={periodCategorySpend}
          categories={categories}
        />
        <SixCycleIncomeExpenseChart points={sixCycleBars} />
      </div>

      {/* Month-over-Month Category Comparison Table (Top 6) */}
      <section className="ios-card space-y-3 rounded-3xl p-5">
        <h3 className="text-sm font-bold text-[var(--label-primary)]">
          {t(prefs.language, 'momTitle')}
        </h3>

        {momRows.length === 0 ? (
          <p className="text-xs text-[var(--label-secondary)]">
            {t(prefs.language, 'noTransactionsToday')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="ios-hairline-b text-[var(--label-secondary)]">
                  <th className="pb-2.5 text-start font-semibold">
                    {t(prefs.language, 'momCategory')}
                  </th>
                  <th className="pb-2.5 text-end font-semibold">
                    {t(prefs.language, 'momCurrent')}
                  </th>
                  <th className="pb-2.5 text-end font-semibold">
                    {t(prefs.language, 'momPrevious')}
                  </th>
                  <th className="pb-2.5 text-end font-semibold">
                    {t(prefs.language, 'momChange')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--separator)]">
                {momRows.map((row) => {
                  const cat = catMap.get(row.categoryId);
                  const increased = row.deltaSAR > 0;
                  const decreased = row.deltaSAR < 0;

                  return (
                    <tr key={row.categoryId}>
                      <td className="py-3 pe-1.5">
                        <div className="flex items-center gap-2">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${cat?.color || '#007AFF'} 15%, transparent)`,
                              color: cat?.color || '#007AFF',
                            }}
                          >
                            <CategoryIcon name={cat?.icon || 'Tag'} size={14} />
                          </span>
                          <span className="font-semibold leading-snug text-[var(--label-primary)]">
                            {cat ? (isAr ? cat.nameAr : cat.nameEn) : row.categoryId}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 ps-1.5 text-end whitespace-nowrap">
                        <CurrencyAmount
                          amount={row.currentSAR}
                          currency="SAR"
                          lang={prefs.language}
                          numeralStyle={prefs.numeralStyle}
                          currencyDisplayMode={prefs.currencyDisplayMode}
                          privacyMasked={prefs.privacyMasked}
                          decimals={0}
                          className="font-bold text-[var(--label-primary)]"
                        />
                      </td>
                      <td className="py-3 ps-1.5 text-end whitespace-nowrap">
                        <CurrencyAmount
                          amount={row.previousSAR}
                          currency="SAR"
                          lang={prefs.language}
                          numeralStyle={prefs.numeralStyle}
                          currencyDisplayMode={prefs.currencyDisplayMode}
                          privacyMasked={prefs.privacyMasked}
                          decimals={0}
                          className="text-[var(--label-secondary)]"
                        />
                      </td>
                      <td className="py-3 ps-1.5 text-end whitespace-nowrap">
                        <div className="flex flex-col items-end gap-0.5">
                          <CurrencyAmount
                            amount={row.deltaSAR}
                            currency="SAR"
                            lang={prefs.language}
                            numeralStyle={prefs.numeralStyle}
                            currencyDisplayMode={prefs.currencyDisplayMode}
                            privacyMasked={prefs.privacyMasked}
                            decimals={0}
                            showSign
                            className={`font-bold ${
                              increased
                                ? 'text-[var(--tint-red)]'
                                : decreased
                                  ? 'text-[var(--tint-green)]'
                                  : 'text-[var(--label-secondary)]'
                            }`}
                          />
                          {row.pctChange !== null && (
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                                increased
                                  ? 'bg-[var(--tint-red)]/12 text-[var(--tint-red)]'
                                  : decreased
                                    ? 'bg-[var(--tint-green)]/12 text-[var(--tint-green)]'
                                    : 'bg-[var(--bg-grouped)] text-[var(--label-secondary)]'
                              }`}
                            >
                              {row.pctChange > 0 ? '+' : ''}
                              {formatNumber(row.pctChange, prefs.language, prefs.numeralStyle, {
                                maximumFractionDigits: 0,
                              })}
                              %
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Essential / Normal / Non-Essential Ratio Bar */}
      <section className="ios-card space-y-3 rounded-3xl p-5">
        <h3 className="text-sm font-bold text-[var(--label-primary)]">
          {t(prefs.language, 'importanceBarTitle')}
        </h3>

        <div className="flex h-4 w-full overflow-hidden rounded-full bg-[var(--bg-grouped)]">
          {importance.essentialPct > 0 && (
            <div
              className="h-full bg-[var(--tint-blue)]"
              style={{ width: `${importance.essentialPct}%` }}
            />
          )}
          {importance.normalPct > 0 && (
            <div
              className="h-full bg-[var(--tint-green)]"
              style={{ width: `${importance.normalPct}%` }}
            />
          )}
          {importance.nonEssentialPct > 0 && (
            <div
              className="h-full bg-[var(--tint-orange)]"
              style={{ width: `${importance.nonEssentialPct}%` }}
            />
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="flex flex-col items-center justify-between rounded-2xl bg-[var(--bg-grouped)] px-2 py-3 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--label-secondary)] whitespace-nowrap">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--tint-blue)]" />
              <span>{t(prefs.language, 'impEssential')}</span>
            </div>
            <div className="mt-1.5 text-sm font-bold text-[var(--label-primary)] tabular-nums">
              {formatNumber(importance.essentialPct, prefs.language, prefs.numeralStyle, {
                maximumFractionDigits: 0,
              })}
              %
            </div>
            <CurrencyAmount
              amount={importance.essentialSAR}
              currency="SAR"
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              privacyMasked={prefs.privacyMasked}
              decimals={0}
              className="mt-0.5 text-[11px] text-[var(--label-secondary)]"
            />
          </div>

          <div className="flex flex-col items-center justify-between rounded-2xl bg-[var(--bg-grouped)] px-2 py-3 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--label-secondary)] whitespace-nowrap">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--tint-green)]" />
              <span>{t(prefs.language, 'impNormal')}</span>
            </div>
            <div className="mt-1.5 text-sm font-bold text-[var(--label-primary)] tabular-nums">
              {formatNumber(importance.normalPct, prefs.language, prefs.numeralStyle, {
                maximumFractionDigits: 0,
              })}
              %
            </div>
            <CurrencyAmount
              amount={importance.normalSAR}
              currency="SAR"
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              privacyMasked={prefs.privacyMasked}
              decimals={0}
              className="mt-0.5 text-[11px] text-[var(--label-secondary)]"
            />
          </div>

          <div className="flex flex-col items-center justify-between rounded-2xl bg-[var(--bg-grouped)] px-2 py-3 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--label-secondary)] whitespace-nowrap">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--tint-orange)]" />
              <span>{t(prefs.language, 'impNonEssential')}</span>
            </div>
            <div className="mt-1.5 text-sm font-bold text-[var(--label-primary)] tabular-nums">
              {formatNumber(importance.nonEssentialPct, prefs.language, prefs.numeralStyle, {
                maximumFractionDigits: 0,
              })}
              %
            </div>
            <CurrencyAmount
              amount={importance.nonEssentialSAR}
              currency="SAR"
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              privacyMasked={prefs.privacyMasked}
              decimals={0}
              className="mt-0.5 text-[11px] text-[var(--label-secondary)]"
            />
          </div>
        </div>
      </section>

      {/* What-If Simulator + Habit Frequency Detector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <WhatIfSavingsSimulator
          monthlyDiscretionarySAR={importance.nonEssentialSAR}
          currentMonthlySavingsSAR={currentMonthlySavings}
        />

        <section className="ios-card space-y-3 rounded-3xl p-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--tint-blue)]/14 text-[var(--tint-blue)]">
              <Repeat size={18} aria-hidden="true" />
            </span>
            <h3 className="text-sm font-bold text-[var(--label-primary)]">
              {t(prefs.language, 'habitsTitle')}
            </h3>
          </div>

          {habits.length === 0 ? (
            <p className="text-xs text-[var(--label-secondary)]">
              {t(prefs.language, 'noTransactionsToday')}
            </p>
          ) : (
            <div className="divide-y divide-[var(--separator)]">
              {habits.map((h) => (
                <div
                  key={h.name}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold leading-snug text-[var(--label-primary)]">{h.name}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--label-secondary)]">
                      {t(prefs.language, 'habitsTimes', {
                        count: formatNumber(h.count, prefs.language, prefs.numeralStyle, {
                          maximumFractionDigits: 0,
                        }),
                      })}
                    </div>
                  </div>
                  <CurrencyAmount
                    amount={h.totalSAR}
                    currency="SAR"
                    lang={prefs.language}
                    numeralStyle={prefs.numeralStyle}
                    currencyDisplayMode={prefs.currencyDisplayMode}
                    privacyMasked={prefs.privacyMasked}
                    decimals={0}
                    className="font-bold text-[var(--label-primary)]"
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Zakat, Gold & Silver Calculator */}
      <ZakatGoldCalculator />
    </div>
  );
};
