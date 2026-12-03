import React, { useMemo, useState } from 'react';
import { Check, Pencil, Sparkles, X } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { t } from '../../i18n/translations';
import { formatNumber } from '../../utils/hijri';
import { CategoryIcon } from '../CategoryIcon';
import { CurrencyAmount } from '../CurrencyAmount';

export const BudgetsSection: React.FC = () => {
  const {
    prefs,
    settings,
    categories,
    cycleMetrics,
    updateCategoryBudget,
    apply503020Budgets,
  } = useFinance();
  const isAr = prefs.language === 'ar';

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [budgetDraft, setBudgetDraft] = useState('');

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  const totals = useMemo(() => {
    let totalBudget = 0;
    let totalSpent = 0;
    for (const c of expenseCategories) {
      totalBudget += c.monthlyBudget ?? 0;
      totalSpent += cycleMetrics.categoryNetSpendSAR[c.id] ?? 0;
    }
    return { totalBudget, totalSpent };
  }, [expenseCategories, cycleMetrics.categoryNetSpendSAR]);

  const needs50 = Math.round(settings.monthlyIncomeTarget * 0.5);
  const wants30 = Math.round(settings.monthlyIncomeTarget * 0.3);
  const save20 = Math.max(0, settings.monthlyIncomeTarget - needs50 - wants30);

  const handleSaveEdit = async (categoryId: string) => {
    const num = parseFloat(budgetDraft);
    const clean = Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : undefined;
    await updateCategoryBudget(categoryId, clean);
    setEditingCatId(null);
  };

  return (
    <div className="space-y-4">
      {/* 1-Tap 50/30/20 Salary Allocator Card — Clean Stacked Mobile Hierarchy */}
      <section className="ios-card space-y-3.5 rounded-3xl p-4 sm:p-5">
        {/* Row 1: Icon + Full Title on one clean line */}
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--tint-blue)]/14 text-[var(--tint-blue)]">
            <Sparkles size={17} aria-hidden="true" />
          </span>
          <h3 className="text-[16px] font-bold leading-snug text-[var(--label-primary)]">
            {t(prefs.language, 'budgetAllocatorTitle')}
          </h3>
        </div>

        {/* Row 2: Subtitle */}
        <p className="text-xs leading-relaxed text-[var(--label-secondary)]">
          {t(prefs.language, 'budgetAllocatorDesc')}
        </p>

        {/* Row 3: Full-width CTA Pill Button */}
        <button
          type="button"
          onClick={() => void apply503020Budgets()}
          className="min-h-[44px] w-full rounded-2xl bg-[var(--tint-blue)] px-4 text-xs font-bold text-white transition-opacity active:opacity-85"
        >
          {t(prefs.language, 'budgetAllocatorApply')}
        </button>

        {/* 3 Uniform Equal-Height Mini-Summary Tiles */}
        <div className="ios-hairline-t grid grid-cols-3 gap-2 pt-3.5">
          <div className="flex flex-col items-center justify-center rounded-2xl bg-[var(--bg-grouped)] px-2 py-3 text-center">
            <div className="text-[11px] font-semibold leading-tight text-[var(--label-secondary)] whitespace-nowrap">
              {isAr ? '50% ضروري' : '50% Needs'}
            </div>
            <CurrencyAmount
              amount={needs50}
              currency="SAR"
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              privacyMasked={prefs.privacyMasked}
              decimals={0}
              className="mt-1.5 text-sm font-bold text-[var(--label-primary)]"
            />
          </div>
          <div className="flex flex-col items-center justify-center rounded-2xl bg-[var(--bg-grouped)] px-2 py-3 text-center">
            <div className="text-[11px] font-semibold leading-tight text-[var(--label-secondary)] whitespace-nowrap">
              {isAr ? '30% كمالي' : '30% Wants'}
            </div>
            <CurrencyAmount
              amount={wants30}
              currency="SAR"
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              privacyMasked={prefs.privacyMasked}
              decimals={0}
              className="mt-1.5 text-sm font-bold text-[var(--tint-orange)]"
            />
          </div>
          <div className="flex flex-col items-center justify-center rounded-2xl bg-[var(--bg-grouped)] px-2 py-3 text-center">
            <div className="text-[11px] font-semibold leading-tight text-[var(--label-secondary)] whitespace-nowrap">
              {isAr ? '20% ادخار' : '20% Savings'}
            </div>
            <CurrencyAmount
              amount={save20}
              currency="SAR"
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              privacyMasked={prefs.privacyMasked}
              decimals={0}
              className="mt-1.5 text-sm font-bold text-[var(--tint-green)]"
            />
          </div>
        </div>
      </section>

      {/* Overall Cycle Budget Summary */}
      <div className="ios-card flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
        <span className="text-xs font-semibold text-[var(--label-secondary)]">
          {t(prefs.language, 'paydayCycleLabel')}
        </span>
        <div className="flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap">
          <CurrencyAmount
            amount={totals.totalSpent}
            currency="SAR"
            lang={prefs.language}
            numeralStyle={prefs.numeralStyle}
            currencyDisplayMode={prefs.currencyDisplayMode}
            privacyMasked={prefs.privacyMasked}
            decimals={0}
            className="font-bold text-[var(--label-primary)]"
          />
          <span className="text-[var(--label-secondary)]">{t(prefs.language, 'budgetSpentOf')}</span>
          <CurrencyAmount
            amount={totals.totalBudget}
            currency="SAR"
            lang={prefs.language}
            numeralStyle={prefs.numeralStyle}
            currencyDisplayMode={prefs.currencyDisplayMode}
            privacyMasked={prefs.privacyMasked}
            decimals={0}
            className="font-bold text-[var(--tint-blue)]"
          />
        </div>
      </div>

      {/* Category Budgets — Spacious 3-Row Apple Wallet Cards */}
      <div className="space-y-3">
        {expenseCategories.map((cat) => {
          const spent = cycleMetrics.categoryNetSpendSAR[cat.id] ?? 0;
          const budget = cat.monthlyBudget ?? 0;
          const rawPct = budget > 0 ? Math.round((spent / budget) * 100) : 0;
          const barPct = Math.min(100, rawPct);
          const barColor =
            rawPct > 95
              ? 'var(--tint-red)'
              : rawPct >= 75
                ? 'var(--tint-orange)'
                : 'var(--tint-green)';
          const isEditing = editingCatId === cat.id;

          return (
            <div key={cat.id} className="ios-card space-y-3 rounded-3xl p-4">
              {/* Row 1: Category Icon + Full Untruncated Name + Percentage Badge + Edit Pencil */}
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${cat.color} 15%, transparent)`,
                      color: cat.color,
                    }}
                  >
                    <CategoryIcon name={cat.icon} size={18} />
                  </span>
                  <h4 className="min-w-0 flex-1 text-[16px] font-semibold leading-snug text-[var(--label-primary)]">
                    {isAr ? cat.nameAr : cat.nameEn}
                  </h4>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className="rounded-xl px-2.5 py-1 text-xs font-bold tabular-nums whitespace-nowrap"
                    style={{
                      backgroundColor:
                        budget > 0
                          ? `color-mix(in srgb, ${barColor} 14%, transparent)`
                          : 'var(--bg-grouped)',
                      color: budget > 0 ? barColor : 'var(--label-secondary)',
                    }}
                  >
                    {formatNumber(rawPct, prefs.language, prefs.numeralStyle, {
                      maximumFractionDigits: 0,
                    })}
                    %
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingCatId(cat.id);
                      setBudgetDraft(budget > 0 ? String(budget) : '');
                    }}
                    aria-label={`${t(prefs.language, 'edit')} ${isAr ? cat.nameAr : cat.nameEn}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-grouped)] text-[var(--label-secondary)] transition-colors hover:text-[var(--label-primary)]"
                  >
                    <Pencil size={15} />
                  </button>
                </div>
              </div>

              {isEditing && (
                <div className="flex items-center gap-2 rounded-2xl bg-[var(--bg-grouped)] p-2.5">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="50"
                    value={budgetDraft}
                    onChange={(e) => setBudgetDraft(e.target.value)}
                    placeholder={t(prefs.language, 'budgetEditAmount')}
                    aria-label={t(prefs.language, 'budgetEditAmount')}
                    className="min-h-[42px] min-w-0 flex-1 rounded-xl bg-[var(--bg-card)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveEdit(cat.id)}
                    aria-label={t(prefs.language, 'save')}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--tint-blue)] text-white"
                  >
                    <Check size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingCatId(null)}
                    aria-label={t(prefs.language, 'cancel')}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-tertiary)] text-[var(--label-primary)]"
                  >
                    <X size={18} />
                  </button>
                </div>
              )}

              {/* Row 2: Clean Full-Width Rounded Progress Bar */}
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-grouped)]">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${barPct}%`,
                    backgroundColor: budget > 0 ? barColor : 'var(--bg-tertiary)',
                  }}
                />
              </div>

              {/* Row 3: Full Spent / Budget Amount on Start + Compact iOS Rollover Toggle Pill on End */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex shrink-0 items-center gap-1.5 text-xs text-[var(--label-secondary)] whitespace-nowrap">
                  <CurrencyAmount
                    amount={spent}
                    currency="SAR"
                    lang={prefs.language}
                    numeralStyle={prefs.numeralStyle}
                    currencyDisplayMode={prefs.currencyDisplayMode}
                    privacyMasked={prefs.privacyMasked}
                    decimals={0}
                    className="text-sm font-bold text-[var(--label-primary)]"
                  />
                  <span>{t(prefs.language, 'budgetSpentOf')}</span>
                  <CurrencyAmount
                    amount={budget}
                    currency="SAR"
                    lang={prefs.language}
                    numeralStyle={prefs.numeralStyle}
                    currencyDisplayMode={prefs.currencyDisplayMode}
                    privacyMasked={prefs.privacyMasked}
                    decimals={0}
                    className="text-sm font-semibold text-[var(--label-secondary)]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void updateCategoryBudget(cat.id, cat.monthlyBudget, !cat.rolloverEnabled)
                  }
                  aria-pressed={Boolean(cat.rolloverEnabled)}
                  className={`flex min-h-[34px] shrink-0 items-center gap-2 rounded-full px-3 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    cat.rolloverEnabled
                      ? 'bg-[var(--tint-blue)]/14 text-[var(--tint-blue)]'
                      : 'bg-[var(--bg-grouped)] text-[var(--label-secondary)]'
                  }`}
                >
                  <span>
                    {t(
                      prefs.language,
                      cat.rolloverEnabled ? 'budgetRolloverOn' : 'budgetRolloverOff'
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                      cat.rolloverEnabled ? 'bg-[var(--tint-blue)]' : 'bg-[var(--bg-tertiary)]'
                    }`}
                  >
                    <span
                      className={`h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
                        cat.rolloverEnabled
                          ? 'translate-x-3 rtl:-translate-x-3'
                          : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
