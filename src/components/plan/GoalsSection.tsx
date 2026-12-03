import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { SavingsGoal } from '../../types/finance';
import { useFinance } from '../../context/FinanceContext';
import { t } from '../../i18n/translations';
import { formatNumber } from '../../utils/hijri';
import { CurrencyAmount } from '../CurrencyAmount';

const GOAL_COLORS = ['#007AFF', '#34C759', '#FF9500', '#5856D6', '#AF52DE', '#30B0C7'];

export const GoalsSection: React.FC = () => {
  const { prefs, savingsGoals, saveSavingsGoal, deleteSavingsGoal, contributeToGoal } =
    useFinance();
  const isAr = prefs.language === 'ar';

  const [addOpen, setAddOpen] = useState(false);
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [color, setColor] = useState(GOAL_COLORS[0]);

  const [contributingGoalId, setContributingGoalId] = useState<string | null>(null);
  const [contribAmount, setContribAmount] = useState('500');

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetAmount);
    const current = parseFloat(currentAmount) || 0;
    if (!titleAr.trim() || !Number.isFinite(target) || target <= 0) return;

    const goal: SavingsGoal = {
      id: `goal_${Date.now()}`,
      titleAr: titleAr.trim(),
      titleEn: titleEn.trim() || titleAr.trim(),
      targetAmount: target,
      currentAmount: Math.max(0, current),
      currency: 'SAR',
      icon: 'PiggyBank',
      color,
    };

    await saveSavingsGoal(goal);
    setTitleAr('');
    setTitleEn('');
    setTargetAmount('');
    setCurrentAmount('0');
    setAddOpen(false);
  };

  const handleConfirmContribute = async (goalId: string) => {
    const val = parseFloat(contribAmount);
    if (!Number.isFinite(val) || val <= 0) return;
    await contributeToGoal(goalId, val);
    setContributingGoalId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 px-1">
        <h3 className="text-[15px] font-bold leading-snug text-[var(--label-primary)]">
          {t(prefs.language, 'savingsGoalsTitle')}
        </h3>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-2xl bg-[var(--tint-blue)] px-3.5 text-xs font-bold text-white whitespace-nowrap active:opacity-85"
        >
          <Plus size={16} aria-hidden="true" />
          <span>{t(prefs.language, 'goalsAdd')}</span>
        </button>
      </div>

      {/* Sinking Funds & Savings Goals Grid with Native SVG Progress Rings */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {savingsGoals.map((goal) => {
          const pct =
            goal.targetAmount > 0
              ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
              : 0;
          const radius = 30;
          const circumference = 2 * Math.PI * radius;
          const dashOffset = circumference - (pct / 100) * circumference;
          const isContributing = contributingGoalId === goal.id;

          return (
            <div key={goal.id} className="ios-card flex flex-col justify-between gap-3 rounded-3xl p-4">
              <div className="flex items-center gap-3.5">
                {/* Native SVG Progress Ring */}
                <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 76 76" className="h-20 w-20 -rotate-90" aria-hidden="true">
                    <circle
                      cx="38"
                      cy="38"
                      r={radius}
                      fill="none"
                      stroke="var(--bg-grouped)"
                      strokeWidth="7"
                    />
                    <circle
                      cx="38"
                      cy="38"
                      r={radius}
                      fill="none"
                      stroke={goal.color || 'var(--tint-blue)'}
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                  <span className="absolute text-xs font-bold text-[var(--label-primary)] tabular-nums">
                    {formatNumber(pct, prefs.language, prefs.numeralStyle, {
                      maximumFractionDigits: 0,
                    })}
                    %
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-bold leading-snug text-[var(--label-primary)]">
                    {isAr ? goal.titleAr : goal.titleEn}
                  </div>
                  <div className="mt-1">
                    <CurrencyAmount
                      amount={goal.currentAmount}
                      currency={goal.currency}
                      lang={prefs.language}
                      numeralStyle={prefs.numeralStyle}
                      currencyDisplayMode={prefs.currencyDisplayMode}
                      privacyMasked={prefs.privacyMasked}
                      decimals={0}
                      className="text-base font-bold text-[var(--label-primary)]"
                    />
                  </div>
                  <div className="text-xs text-[var(--label-secondary)]">
                    {t(prefs.language, 'goalsTarget')}:{' '}
                    <CurrencyAmount
                      amount={goal.targetAmount}
                      currency={goal.currency}
                      lang={prefs.language}
                      numeralStyle={prefs.numeralStyle}
                      currencyDisplayMode={prefs.currencyDisplayMode}
                      privacyMasked={prefs.privacyMasked}
                      decimals={0}
                      className="font-semibold"
                    />
                  </div>
                </div>
              </div>

              {isContributing ? (
                <div className="flex items-center gap-2 rounded-2xl bg-[var(--bg-grouped)] p-2">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    step="50"
                    value={contribAmount}
                    onChange={(e) => setContribAmount(e.target.value)}
                    aria-label={t(prefs.language, 'goalsContribute')}
                    className="min-h-[42px] flex-1 rounded-xl bg-[var(--bg-card)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleConfirmContribute(goal.id)}
                    className="min-h-[42px] rounded-xl bg-[var(--tint-green)] px-3.5 text-xs font-bold text-white"
                  >
                    {t(prefs.language, 'confirm')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setContributingGoalId(null)}
                    aria-label={t(prefs.language, 'cancel')}
                    className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-tertiary)] text-[var(--label-primary)]"
                  >
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setContributingGoalId(goal.id);
                      setContribAmount('500');
                    }}
                    className="min-h-[44px] flex-1 rounded-2xl bg-[var(--tint-blue)]/14 px-3 text-xs font-bold text-[var(--tint-blue)] active:bg-[var(--tint-blue)]/25"
                  >
                    + {t(prefs.language, 'goalsContribute')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteSavingsGoal(goal.id)}
                    aria-label={`${t(prefs.language, 'delete')} ${isAr ? goal.titleAr : goal.titleEn}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-grouped)] text-[var(--tint-red)]"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Goal Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t(prefs.language, 'goalsAdd')}
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleSaveGoal}
            onClick={(e) => e.stopPropagation()}
            className="ios-elevated pb-safe w-full max-w-md space-y-4 rounded-t-3xl p-5 sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--label-primary)]">
                {t(prefs.language, 'goalsAdd')}
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label={t(prefs.language, 'close')}
                className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--label-secondary)]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'templateTitleAr')}
                <input
                  type="text"
                  required
                  value={titleAr}
                  onChange={(e) => setTitleAr(e.target.value)}
                  placeholder="تأمين السيارة / صندوق العيد"
                  className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'templateTitleEn')}
                <input
                  type="text"
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                  placeholder="Car Insurance / Eid Fund"
                  className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'goalsTarget')} (SAR)
                <input
                  type="number"
                  inputMode="decimal"
                  required
                  min="1"
                  step="100"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  placeholder="10000"
                  className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'currentBalance')} (SAR)
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="100"
                  value={currentAmount}
                  onChange={(e) => setCurrentAmount(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
                />
              </label>
            </div>

            <div className="flex items-center gap-2">
              {GOAL_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Color ${c}`}
                  className={`h-9 w-9 rounded-full transition-transform ${
                    color === c ? 'scale-110 ring-2 ring-[var(--label-primary)] ring-offset-2' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>

            <button
              type="submit"
              className="min-h-[48px] w-full rounded-2xl bg-[var(--tint-blue)] text-sm font-bold text-white"
            >
              {t(prefs.language, 'save')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
