import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Coins, ShieldCheck, Sliders, Sparkles } from 'lucide-react';
import type { Category } from '../types/finance';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { formatNumber } from '../utils/hijri';
import { calculateZakat, type SixCycleBarPoint } from '../utils/planning';
import { CurrencyAmount } from './CurrencyAmount';

/* ============================================================================
 * 1. Native SVG Interactive Donut Chart (Category Spending Breakdown)
 * ============================================================================ */
interface InteractiveCategoryDonutProps {
  categorySpend: Record<string, number>;
  categories: Category[];
}

export const InteractiveCategoryDonut: React.FC<InteractiveCategoryDonutProps> = ({
  categorySpend,
  categories,
}) => {
  const { prefs } = useFinance();
  const isAr = prefs.language === 'ar';
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const slices = useMemo(() => {
    const entries = Object.entries(categorySpend)
      .filter(([, amt]) => amt > 0)
      .sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, amt]) => sum + amt, 0);
    if (total <= 0) return { total: 0, items: [] };

    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    let cumulativeFraction = 0;

    const items = entries.map(([catId, amount]) => {
      const fraction = amount / total;
      const dashLength = fraction * circumference;
      const dashOffset = -cumulativeFraction * circumference;
      cumulativeFraction += fraction;
      const cat = catMap.get(catId);
      return {
        catId,
        label: cat ? (isAr ? cat.nameAr : cat.nameEn) : catId,
        color: cat?.color || '#007AFF',
        amount,
        pct: Math.round(fraction * 100),
        dashLength,
        dashOffset,
        circumference,
      };
    });

    return { total, items };
  }, [categorySpend, catMap, isAr]);

  const activeSlice = slices.items.find((s) => s.catId === selectedId) ?? null;

  return (
    <section className="ios-card space-y-4 rounded-3xl p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--label-primary)]">
            {t(prefs.language, 'donutChartTitle')}
          </h3>
          <p className="text-xs text-[var(--label-secondary)]">
            {t(prefs.language, 'donutTapHint')}
          </p>
        </div>
        {activeSlice && (
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="min-h-[34px] rounded-xl bg-[var(--bg-grouped)] px-3 text-xs font-semibold text-[var(--tint-blue)]"
          >
            {t(prefs.language, 'all')}
          </button>
        )}
      </div>

      {slices.items.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--label-secondary)]">
          {t(prefs.language, 'noTransactionsToday')}
        </p>
      ) : (
        <div className="flex flex-col items-center gap-5 lg:grid lg:grid-cols-12 lg:items-center">
          {/* Interactive SVG Donut */}
          <div className="relative mx-auto flex h-48 w-48 shrink-0 items-center justify-center lg:col-span-5">
            <svg
              viewBox="0 0 180 180"
              className="h-48 w-48 -rotate-90"
              role="img"
              aria-label={t(prefs.language, 'donutChartTitle')}
            >
              <circle
                cx="90"
                cy="90"
                r="64"
                fill="none"
                stroke="var(--bg-grouped)"
                strokeWidth="22"
              />
              {slices.items.map((slice) => {
                const isSelected = selectedId === slice.catId;
                const dimmed = selectedId !== null && !isSelected;
                return (
                  <circle
                    key={slice.catId}
                    cx="90"
                    cy="90"
                    r="64"
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={isSelected ? 26 : 22}
                    strokeDasharray={`${Math.max(1, slice.dashLength - 2)} ${slice.circumference}`}
                    strokeDashoffset={slice.dashOffset}
                    opacity={dimmed ? 0.3 : 1}
                    className="cursor-pointer transition-all duration-200"
                    onClick={() =>
                      setSelectedId((prev) => (prev === slice.catId ? null : slice.catId))
                    }
                  >
                    <title>
                      {slice.label}: {slice.amount.toFixed(0)} SAR ({slice.pct}%)
                    </title>
                  </circle>
                );
              })}
            </svg>

            {/* Center Metric */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <span className="max-w-[110px] truncate text-[11px] font-semibold text-[var(--label-secondary)]">
                {activeSlice ? activeSlice.label : t(prefs.language, 'cycleExpense')}
              </span>
              <CurrencyAmount
                amount={activeSlice ? activeSlice.amount : slices.total}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                decimals={0}
                className="mt-0.5 text-base font-bold text-[var(--label-primary)]"
              />
              {activeSlice && (
                <span className="text-[11px] font-bold text-[var(--tint-blue)] tabular-nums">
                  {formatNumber(activeSlice.pct, prefs.language, prefs.numeralStyle, {
                    maximumFractionDigits: 0,
                  })}
                  %
                </span>
              )}
            </div>
          </div>

          {/* Clickable Category Legend */}
          <div className="w-full space-y-1.5 lg:col-span-7">
            {slices.items.slice(0, 6).map((slice) => {
              const isSelected = selectedId === slice.catId;
              return (
                <button
                  key={slice.catId}
                  type="button"
                  onClick={() =>
                    setSelectedId((prev) => (prev === slice.catId ? null : slice.catId))
                  }
                  className={`flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-2xl px-3 py-2 text-start transition-colors ${
                    isSelected ? 'bg-[var(--tint-blue)]/12' : 'hover:bg-[var(--bg-grouped)]'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="text-xs font-semibold leading-snug text-[var(--label-primary)]">
                      {slice.label}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <CurrencyAmount
                      amount={slice.amount}
                      currency="SAR"
                      lang={prefs.language}
                      numeralStyle={prefs.numeralStyle}
                      currencyDisplayMode={prefs.currencyDisplayMode}
                      privacyMasked={prefs.privacyMasked}
                      decimals={0}
                      className="text-xs font-bold text-[var(--label-primary)]"
                    />
                    <span className="w-9 text-end text-[11px] font-semibold text-[var(--label-secondary)] tabular-nums">
                      {formatNumber(slice.pct, prefs.language, prefs.numeralStyle, {
                        maximumFractionDigits: 0,
                      })}
                      %
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

/* ============================================================================
 * 2. Native SVG Income vs. Expense Bar Chart (Last 6 Cycles)
 * ============================================================================ */
interface SixCycleIncomeExpenseChartProps {
  points: SixCycleBarPoint[];
}

export const SixCycleIncomeExpenseChart: React.FC<SixCycleIncomeExpenseChartProps> = ({
  points,
}) => {
  const { prefs } = useFinance();
  const isAr = prefs.language === 'ar';

  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.incomeSAR, p.expenseSAR))
  );

  return (
    <section className="ios-card space-y-4 rounded-3xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--label-primary)]">
          {t(prefs.language, 'sixCycleBarTitle')}
        </h3>
        <div className="flex items-center gap-3 text-xs font-semibold">
          <span className="flex items-center gap-1.5 text-[var(--tint-green)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--tint-green)]" />
            <span>{t(prefs.language, 'typeIncome')}</span>
          </span>
          <span className="flex items-center gap-1.5 text-[var(--tint-red)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--tint-red)]" />
            <span>{t(prefs.language, 'typeExpense')}</span>
          </span>
        </div>
      </div>

      <div className="rounded-2xl bg-[var(--bg-grouped)] p-3.5">
        <svg
          viewBox="0 0 360 156"
          className="h-40 w-full overflow-visible"
          role="img"
          aria-label={t(prefs.language, 'sixCycleBarTitle')}
        >
          {/* Baseline */}
          <line x1="8" y1="124" x2="352" y2="124" stroke="var(--separator)" strokeWidth="1" />
          <line
            x1="8"
            y1="66"
            x2="352"
            y2="66"
            stroke="var(--separator)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {points.map((pt, idx) => {
            const slotW = 344 / Math.max(1, points.length);
            const groupCenter = 8 + idx * slotW + slotW / 2;
            const barW = 14;
            const gap = 4;

            const incH =
              pt.incomeSAR > 0 ? Math.max(6, Math.round((pt.incomeSAR / maxVal) * 102)) : 3;
            const expH =
              pt.expenseSAR > 0 ? Math.max(6, Math.round((pt.expenseSAR / maxVal) * 102)) : 3;

            return (
              <g key={pt.cycleKey}>
                <rect
                  x={groupCenter - barW - gap / 2}
                  y={124 - incH}
                  width={barW}
                  height={incH}
                  rx="5"
                  fill={pt.incomeSAR > 0 ? 'var(--tint-green)' : 'var(--bg-tertiary)'}
                >
                  <title>
                    {isAr ? pt.labelAr : pt.labelEn} — {t(prefs.language, 'typeIncome')}:{' '}
                    {pt.incomeSAR.toFixed(0)} SAR
                  </title>
                </rect>
                <rect
                  x={groupCenter + gap / 2}
                  y={124 - expH}
                  width={barW}
                  height={expH}
                  rx="5"
                  fill={pt.expenseSAR > 0 ? 'var(--tint-red)' : 'var(--bg-tertiary)'}
                >
                  <title>
                    {isAr ? pt.labelAr : pt.labelEn} — {t(prefs.language, 'typeExpense')}:{' '}
                    {pt.expenseSAR.toFixed(0)} SAR
                  </title>
                </rect>
                <text
                  x={groupCenter}
                  y="144"
                  textAnchor="middle"
                  fill="var(--label-secondary)"
                  fontSize="11"
                  fontWeight="600"
                >
                  {isAr ? pt.labelAr : pt.labelEn}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};

/* ============================================================================
 * 3. Interactive What-If Savings Simulator (2 Smooth Sliders)
 * ============================================================================ */
interface WhatIfSavingsSimulatorProps {
  monthlyDiscretionarySAR: number;
  currentMonthlySavingsSAR: number;
}

export const WhatIfSavingsSimulator: React.FC<WhatIfSavingsSimulatorProps> = ({
  monthlyDiscretionarySAR,
  currentMonthlySavingsSAR,
}) => {
  const { prefs } = useFinance();
  const [cutPct, setCutPct] = useState(25);
  const [extraMonthlySAR, setExtraMonthlySAR] = useState(500);

  const baselineMonthly = Math.max(0, currentMonthlySavingsSAR);
  const discretionaryBase = Math.max(monthlyDiscretionarySAR, 1200);
  const savedFromCutMonthly = Math.round(discretionaryBase * (cutPct / 100));
  const projectedMonthly = baselineMonthly + savedFromCutMonthly + extraMonthlySAR;
  const projected12m = projectedMonthly * 12;

  return (
    <section className="ios-card space-y-4 rounded-3xl p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--tint-green)]/14 text-[var(--tint-green)]">
            <Sliders size={18} aria-hidden="true" />
          </span>
          <h3 className="text-sm font-bold text-[var(--label-primary)]">
            {t(prefs.language, 'whatIfTitle')}
          </h3>
        </div>
        <Sparkles size={16} className="text-[var(--tint-blue)]" aria-hidden="true" />
      </div>

      {/* Live Projected 12-Month Savings Output */}
      <div className="rounded-2xl bg-[var(--bg-grouped)] p-4">
        <div className="text-xs font-semibold text-[var(--label-secondary)]">
          {t(prefs.language, 'whatIfProjected12m')}
        </div>
        <CurrencyAmount
          amount={projected12m}
          currency="SAR"
          lang={prefs.language}
          numeralStyle={prefs.numeralStyle}
          currencyDisplayMode={prefs.currencyDisplayMode}
          privacyMasked={prefs.privacyMasked}
          decimals={0}
          className="mt-1 text-3xl font-bold text-[var(--tint-green)]"
        />
      </div>

      {/* Slider 1: Cut Discretionary % */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-semibold">
          <label htmlFor="slider-cut-discretionary" className="text-[var(--label-primary)]">
            {t(prefs.language, 'whatIfCutDiscretionary')}
          </label>
          <span className="font-bold text-[var(--tint-blue)] tabular-nums">
            {formatNumber(cutPct, prefs.language, prefs.numeralStyle, {
              maximumFractionDigits: 0,
            })}
            %
          </span>
        </div>
        <input
          id="slider-cut-discretionary"
          type="range"
          min={0}
          max={80}
          step={5}
          value={cutPct}
          onChange={(e) => setCutPct(Number(e.target.value))}
          className="h-2 w-full cursor-pointer accent-[var(--tint-blue)]"
        />
      </div>

      {/* Slider 2: Extra Monthly Savings */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-semibold">
          <label htmlFor="slider-extra-savings" className="text-[var(--label-primary)]">
            {t(prefs.language, 'whatIfExtraSavings')}
          </label>
          <CurrencyAmount
            amount={extraMonthlySAR}
            currency="SAR"
            lang={prefs.language}
            numeralStyle={prefs.numeralStyle}
            currencyDisplayMode={prefs.currencyDisplayMode}
            privacyMasked={prefs.privacyMasked}
            decimals={0}
            className="font-bold text-[var(--tint-green)]"
          />
        </div>
        <input
          id="slider-extra-savings"
          type="range"
          min={0}
          max={5000}
          step={100}
          value={extraMonthlySAR}
          onChange={(e) => setExtraMonthlySAR(Number(e.target.value))}
          className="h-2 w-full cursor-pointer accent-[var(--tint-green)]"
        />
      </div>
    </section>
  );
};

/* ============================================================================
 * 4. Zakat, Gold & Silver Calculator (حاسبة الزكاة والذهب والفضة)
 * ============================================================================ */
export const ZakatGoldCalculator: React.FC = () => {
  const { prefs, trueNetWorth, updateSettings, showNotice } = useFinance();

  const autoEligibleCash = Math.max(
    0,
    Math.round((trueNetWorth.liquidCashAndBankSAR + trueNetWorth.savingsAccountsSAR) * 100) / 100
  );
  const autoReceivables = Math.max(0, trueNetWorth.moneyLentSAR);
  const autoImmediateDebts = Math.max(
    0,
    Math.round((trueNetWorth.moneyBorrowedSAR + trueNetWorth.creditCardDebtSAR) * 100) / 100
  );

  const [cashInput, setCashInput] = useState(String(autoEligibleCash));
  const [gold24g, setGold24g] = useState('0');
  const [gold21g, setGold21g] = useState('0');
  const [gold18g, setGold18g] = useState('0');
  const [silverG, setSilverG] = useState('0');
  const [goldPrice24k, setGoldPrice24k] = useState('355');
  const [receivables, setReceivables] = useState(String(autoReceivables));
  const [immediateDebts, setImmediateDebts] = useState(String(autoImmediateDebts));
  const [calendar, setCalendar] = useState<'hijri' | 'gregorian'>('hijri');

  // Keep auto-pulled cash/receivables/debts synced when balances change
  useEffect(() => {
    setCashInput(String(autoEligibleCash));
    setReceivables(String(autoReceivables));
    setImmediateDebts(String(autoImmediateDebts));
  }, [autoEligibleCash, autoReceivables, autoImmediateDebts]);

  const zakat = useMemo(
    () =>
      calculateZakat({
        cashAndSavingsSAR: parseFloat(cashInput) || 0,
        gold24kGrams: parseFloat(gold24g) || 0,
        gold21kGrams: parseFloat(gold21g) || 0,
        gold18kGrams: parseFloat(gold18g) || 0,
        silverGrams: parseFloat(silverG) || 0,
        receivablesSAR: parseFloat(receivables) || 0,
        immediateDebtsSAR: parseFloat(immediateDebts) || 0,
        gold24kPricePerGramSAR: parseFloat(goldPrice24k) || 0,
        silverPricePerGramSAR: 4.2,
        calendar,
      }),
    [cashInput, gold24g, gold21g, gold18g, silverG, receivables, immediateDebts, goldPrice24k, calendar]
  );

  const handleSyncGoldToNetWorth = async () => {
    await updateSettings({ goldHoldingsValueSAR: zakat.goldValueSAR });
    showNotice('تم تحديث قيمة الذهب في صافي الثروة', 'Gold value synced to True Net Worth');
  };

  return (
    <section
      aria-label={t(prefs.language, 'zakatTitle')}
      className="ios-card space-y-4 rounded-3xl p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--tint-orange)]/15 text-[var(--tint-orange)]">
            <Coins size={20} aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-base font-bold text-[var(--label-primary)]">
              {t(prefs.language, 'zakatTitle')}
            </h3>
            <p className="text-xs text-[var(--label-secondary)]">
              {t(prefs.language, 'zakatNisabLabel')}:{' '}
              <CurrencyAmount
                amount={zakat.nisabThresholdSAR}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                decimals={0}
                className="font-bold text-[var(--label-primary)]"
              />
            </p>
          </div>
        </div>
      </div>

      {/* Hijri (2.5%) vs Gregorian (2.577%) Switcher */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--bg-grouped)] p-1">
        {(
          [
            ['hijri', 'zakatCalendarHijri'],
            ['gregorian', 'zakatCalendarGreg'],
          ] as const
        ).map(([key, labelKey]) => (
          <button
            key={key}
            type="button"
            onClick={() => setCalendar(key)}
            className={`min-h-[40px] rounded-xl px-3 text-xs font-bold transition-colors ${
              calendar === key
                ? 'bg-[var(--bg-card)] text-[var(--tint-blue)] shadow-xs'
                : 'text-[var(--label-secondary)]'
            }`}
          >
            {t(prefs.language, labelKey)}
          </button>
        ))}
      </div>

      {/* Inputs Grid: Clean 2-column grid on mobile and desktop */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <label className="flex flex-col justify-between text-[11px] font-semibold leading-snug text-[var(--label-secondary)] sm:text-xs">
          <span>{t(prefs.language, 'zakatCashAuto')}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="10"
            value={cashInput}
            onChange={(e) => setCashInput(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
          />
        </label>

        <label className="flex flex-col justify-between text-[11px] font-semibold leading-snug text-[var(--label-secondary)] sm:text-xs">
          <span>{t(prefs.language, 'zakatGoldPrice')}</span>
          <input
            type="number"
            inputMode="decimal"
            min="1"
            step="1"
            value={goldPrice24k}
            onChange={(e) => setGoldPrice24k(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
          />
        </label>

        <label className="flex flex-col justify-between text-[11px] font-semibold leading-snug text-[var(--label-secondary)] sm:text-xs">
          <span>{t(prefs.language, 'zakatGold24')}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.5"
            value={gold24g}
            onChange={(e) => setGold24g(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
          />
        </label>

        <label className="flex flex-col justify-between text-[11px] font-semibold leading-snug text-[var(--label-secondary)] sm:text-xs">
          <span>{t(prefs.language, 'zakatGold21')}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.5"
            value={gold21g}
            onChange={(e) => setGold21g(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
          />
        </label>

        <label className="flex flex-col justify-between text-[11px] font-semibold leading-snug text-[var(--label-secondary)] sm:text-xs">
          <span>{t(prefs.language, 'zakatGold18')}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.5"
            value={gold18g}
            onChange={(e) => setGold18g(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
          />
        </label>

        <label className="flex flex-col justify-between text-[11px] font-semibold leading-snug text-[var(--label-secondary)] sm:text-xs">
          <span>{t(prefs.language, 'zakatSilver')}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            value={silverG}
            onChange={(e) => setSilverG(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
          />
        </label>

        <label className="flex flex-col justify-between text-[11px] font-semibold leading-snug text-[var(--label-secondary)] sm:text-xs">
          <span>{t(prefs.language, 'zakatReceivables')}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="10"
            value={receivables}
            onChange={(e) => setReceivables(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
          />
        </label>

        <label className="flex flex-col justify-between text-[11px] font-semibold leading-snug text-[var(--label-secondary)] sm:text-xs">
          <span>{t(prefs.language, 'zakatDebts')}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="10"
            value={immediateDebts}
            onChange={(e) => setImmediateDebts(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
          />
        </label>
      </div>

      {/* Result Output Card */}
      <div className="space-y-3 rounded-2xl bg-[var(--bg-grouped)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-bold ${
              zakat.isAboveNisab
                ? 'bg-[var(--tint-green)]/15 text-[var(--tint-green)]'
                : 'bg-[var(--bg-tertiary)] text-[var(--label-secondary)]'
            }`}
          >
            {zakat.isAboveNisab ? (
              <CheckCircle2 size={14} aria-hidden="true" />
            ) : (
              <ShieldCheck size={14} aria-hidden="true" />
            )}
            <span>
              {t(prefs.language, zakat.isAboveNisab ? 'zakatAboveNisab' : 'zakatBelowNisab')}
            </span>
          </span>

          {zakat.goldValueSAR > 0 && (
            <button
              type="button"
              onClick={() => void handleSyncGoldToNetWorth()}
              className="min-h-[38px] rounded-xl bg-[var(--tint-orange)]/15 px-3 text-xs font-bold text-[var(--tint-orange)]"
            >
              {t(prefs.language, 'zakatSyncGoldNetWorth')}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'zakatDueAmount')} ({zakat.ratePercent}%)
            </div>
            <CurrencyAmount
              amount={zakat.zakatDueSAR}
              currency="SAR"
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              privacyMasked={prefs.privacyMasked}
              className="mt-0.5 text-3xl font-bold text-[var(--tint-green)]"
            />
          </div>

          <div className="text-end text-xs text-[var(--label-secondary)]">
            <div>
              {t(prefs.language, 'nwGold')}:{' '}
              <CurrencyAmount
                amount={zakat.goldValueSAR}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                decimals={0}
                className="font-bold text-[var(--label-primary)]"
              />
            </div>
            <div>
              {t(prefs.language, 'netWorth')}:{' '}
              <CurrencyAmount
                amount={zakat.netZakatableWealthSAR}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                decimals={0}
                className="font-bold text-[var(--label-primary)]"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
