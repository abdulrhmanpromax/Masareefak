import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, CreditCard, Plus, Trash2, X } from 'lucide-react';
import type { BnplPlan } from '../../types/finance';
import { useFinance } from '../../context/FinanceContext';
import { t } from '../../i18n/translations';
import { formatDateISO, formatNumber } from '../../utils/hijri';
import { computeBnplForecast, getNextThirdOfMonthISO } from '../../utils/planning';
import { CurrencyAmount } from '../CurrencyAmount';
import { IosSelect } from '../IosSelect';

type BnplProvider = BnplPlan['provider'];
type PlanChoice = 3 | 4 | 6 | 12 | 24 | 'pay_next_month';

export const BnplSection: React.FC = () => {
  const {
    prefs,
    settings,
    accounts,
    bnplPlans,
    saveBnplPlan,
    deleteBnplPlan,
    payNextBnplInstallment,
  } = useFinance();

  const isAr = prefs.language === 'ar';
  const today = useMemo(() => new Date(), []);

  const [addOpen, setAddOpen] = useState(false);
  const [provider, setProvider] = useState<BnplProvider>('tabby');
  const [merchant, setMerchant] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [planChoice, setPlanChoice] = useState<PlanChoice>(4);
  const [nextDueDateISO, setNextDueDateISO] = useState(() => formatDateISO(new Date()));
  const [accountId, setAccountId] = useState(() => accounts[0]?.id ?? '');

  const forecast = useMemo(
    () => computeBnplForecast(bnplPlans, today, settings.monthlyIncomeTarget),
    [bnplPlans, today, settings.monthlyIncomeTarget]
  );

  const maxBucket = Math.max(1, ...forecast.months.map((m) => m.totalSAR));

  const formatMonthLabel = (year: number, monthZeroBased: number) => {
    const d = new Date(year, monthZeroBased, 1, 12, 0, 0);
    return new Intl.DateTimeFormat(isAr ? 'ar-SA-u-nu-latn' : 'en-US', {
      month: 'short',
    }).format(d);
  };

  const handleSelectChoice = (choice: PlanChoice) => {
    setPlanChoice(choice);
    if (choice === 'pay_next_month') {
      setProvider('tabby');
      setNextDueDateISO(getNextThirdOfMonthISO(new Date()));
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = parseFloat(totalAmount);
    if (!merchant.trim() || !Number.isFinite(total) || total <= 0) return;

    const isPayNext = planChoice === 'pay_next_month';
    const count = isPayNext ? 1 : planChoice;
    const perInstallment = Math.round((total / count) * 100) / 100;

    const newPlan: BnplPlan = {
      id: `bnpl_${Date.now()}`,
      provider,
      merchant: merchant.trim(),
      totalAmount: total,
      installmentCount: count,
      paidInstallments: 0,
      installmentAmount: perInstallment,
      nextDueDateISO: isPayNext ? getNextThirdOfMonthISO(new Date()) : nextDueDateISO,
      accountId: accountId || accounts[0]?.id || '',
      active: true,
      planKind: isPayNext ? 'pay_next_month' : 'installments',
    };

    await saveBnplPlan(newPlan);
    setMerchant('');
    setTotalAmount('');
    setPlanChoice(4);
    setAddOpen(false);
  };

  const providerLabel = (p: BnplProvider) => {
    if (p === 'tabby') return isAr ? 'تابي' : 'Tabby';
    if (p === 'tamara') return isAr ? 'تمارا' : 'Tamara';
    if (p === 'mispay') return isAr ? 'مس باي' : 'MISpay';
    return isAr ? 'أخرى' : 'Other';
  };

  return (
    <div className="space-y-4">
      {/* High-Load Warning Banner (>15% income) */}
      {forecast.isHighLoad && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl bg-[var(--tint-red)]/14 px-4 py-3.5 text-xs font-semibold text-[var(--tint-red)]"
        >
          <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {t(prefs.language, 'bnplHighLoadWarn', {
              pct: formatNumber(forecast.incomeLoadPercent, prefs.language, prefs.numeralStyle, {
                maximumFractionDigits: 0,
              }),
            })}
          </span>
        </div>
      )}

      {/* Summary + 4-Month Native SVG Cash-Flow Forecast */}
      <section className="ios-card space-y-4 rounded-3xl p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'bnplTotalRemaining')}
            </div>
            <div className="mt-1">
              <CurrencyAmount
                amount={forecast.totalRemainingDebtSAR}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                className="text-3xl font-bold text-[var(--label-primary)]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[var(--tint-blue)] px-4 text-xs font-bold text-white whitespace-nowrap active:opacity-85 sm:w-auto"
          >
            <Plus size={16} aria-hidden="true" />
            <span>{t(prefs.language, 'bnplAddPlan')}</span>
          </button>
        </div>

        {/* Native SVG 4-Month Bar Chart */}
        <div className="rounded-2xl bg-[var(--bg-grouped)] p-4">
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--label-primary)]">
              {t(prefs.language, 'bnplForecastTitle')}
            </span>
            <span className="font-semibold text-[var(--label-secondary)] tabular-nums">
              {formatNumber(forecast.incomeLoadPercent, prefs.language, prefs.numeralStyle, {
                maximumFractionDigits: 0,
              })}
              %
            </span>
          </div>

          <svg
            viewBox="0 0 360 148"
            className="h-36 w-full overflow-visible"
            role="img"
            aria-label={t(prefs.language, 'bnplForecastTitle')}
          >
            {/* Subtle horizontal baseline */}
            <line
              x1="12"
              y1="114"
              x2="348"
              y2="114"
              stroke="var(--separator)"
              strokeWidth="1"
            />
            {forecast.months.map((m, idx) => {
              const slotW = 84;
              const barW = 42;
              const x = 12 + idx * slotW + (slotW - barW) / 2;
              const barH = m.totalSAR > 0 ? Math.max(10, Math.round((m.totalSAR / maxBucket) * 82)) : 4;
              const y = 114 - barH;
              const highMonth =
                settings.monthlyIncomeTarget > 0 &&
                m.totalSAR > settings.monthlyIncomeTarget * 0.15;
              const fill =
                m.totalSAR === 0
                  ? 'var(--bg-tertiary)'
                  : highMonth
                    ? 'var(--tint-red)'
                    : 'var(--tint-blue)';

              return (
                <g key={m.monthKey}>
                  <text
                    x={x + barW / 2}
                    y={Math.max(14, y - 8)}
                    textAnchor="middle"
                    fill="var(--label-primary)"
                    fontSize="11"
                    fontWeight="700"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {prefs.privacyMasked
                      ? '•••'
                      : formatNumber(Math.round(m.totalSAR), prefs.language, prefs.numeralStyle, {
                          maximumFractionDigits: 0,
                        })}
                  </text>
                  <rect x={x} y={y} width={barW} height={barH} rx="10" fill={fill} />
                  <text
                    x={x + barW / 2}
                    y="134"
                    textAnchor="middle"
                    fill="var(--label-secondary)"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {formatMonthLabel(m.year, m.monthZeroBased)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Plans List */}
      <div className="space-y-3">
        {bnplPlans.map((plan) => {
          const remainingCount = Math.max(0, plan.installmentCount - plan.paidInstallments);
          const remainingSAR = Math.round(remainingCount * plan.installmentAmount * 100) / 100;
          const pct =
            plan.installmentCount > 0
              ? Math.round((plan.paidInstallments / plan.installmentCount) * 100)
              : 100;
          const isCompleted = !plan.active || remainingCount === 0;

          return (
            <div key={plan.id} className="ios-card space-y-3 rounded-3xl p-4">
              {/* Row 1: Icon + Full untruncated merchant name + Installment amount */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                    style={{
                      backgroundColor:
                        plan.provider === 'tabby'
                          ? 'color-mix(in srgb, #34C759 15%, transparent)'
                          : 'color-mix(in srgb, #FF9500 15%, transparent)',
                      color: plan.provider === 'tabby' ? '#34C759' : '#FF9500',
                    }}
                  >
                    <CreditCard size={18} aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-bold leading-snug text-[var(--label-primary)]">
                      {plan.merchant}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-lg bg-[var(--bg-grouped)] px-2 py-0.5 text-[11px] font-semibold text-[var(--label-secondary)] whitespace-nowrap">
                        {providerLabel(plan.provider)}
                      </span>
                      {plan.planKind === 'pay_next_month' && (
                        <span className="rounded-lg bg-[var(--tint-blue)]/14 px-2 py-0.5 text-[11px] font-semibold text-[var(--tint-blue)] whitespace-nowrap">
                          {t(prefs.language, 'bnplPayNextMonthLabel')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-end">
                  <CurrencyAmount
                    amount={plan.installmentAmount}
                    currency="SAR"
                    lang={prefs.language}
                    numeralStyle={prefs.numeralStyle}
                    currencyDisplayMode={prefs.currencyDisplayMode}
                    privacyMasked={prefs.privacyMasked}
                    className="text-[15px] font-bold text-[var(--label-primary)]"
                  />
                  <div className="mt-0.5 text-[11px] font-medium text-[var(--label-secondary)] whitespace-nowrap">
                    {isAr ? 'لكل قسط' : 'per payment'}
                  </div>
                </div>
              </div>

              {/* Row 2: Installment progress metadata & remaining balance */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--bg-grouped)] px-3 py-2 text-xs">
                <div className="text-[var(--label-secondary)]">
                  {t(prefs.language, 'bnplPaidProgress', {
                    paid: formatNumber(plan.paidInstallments, prefs.language, prefs.numeralStyle, {
                      maximumFractionDigits: 0,
                    }),
                    total: formatNumber(plan.installmentCount, prefs.language, prefs.numeralStyle, {
                      maximumFractionDigits: 0,
                    }),
                  })}{' '}
                  · {t(prefs.language, 'bnplNextDue')}:{' '}
                  <span dir="ltr" className="inline-block font-semibold text-[var(--label-primary)] tabular-nums">
                    {plan.nextDueDateISO}
                  </span>
                </div>
                <div className="shrink-0 font-semibold text-[var(--label-secondary)] whitespace-nowrap">
                  {isAr ? 'المتبقي:' : 'Left:'}{' '}
                  <CurrencyAmount
                    amount={remainingSAR}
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

              {/* Installment progress bar */}
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-grouped)]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: isCompleted ? 'var(--tint-green)' : 'var(--tint-blue)',
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                {!isCompleted ? (
                  <button
                    type="button"
                    onClick={() => void payNextBnplInstallment(plan.id)}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--tint-blue)]/14 px-4 text-xs font-bold text-[var(--tint-blue)] active:bg-[var(--tint-blue)]/25"
                  >
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>{t(prefs.language, 'bnplPayNext')}</span>
                  </button>
                ) : (
                  <div className="flex min-h-[40px] flex-1 items-center gap-1.5 text-xs font-bold text-[var(--tint-green)]">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>{t(prefs.language, 'bnplCompleted')}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void deleteBnplPlan(plan.id)}
                  aria-label={`${t(prefs.language, 'delete')} ${plan.merchant}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-grouped)] text-[var(--tint-red)]"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add BNPL Plan Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t(prefs.language, 'bnplAddPlan')}
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleCreatePlan}
            onClick={(e) => e.stopPropagation()}
            className="ios-elevated pb-safe w-full max-w-md space-y-4 rounded-t-3xl p-5 sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--label-primary)]">
                {t(prefs.language, 'bnplAddPlan')}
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

            {/* Provider selector */}
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'bnplProvider')}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['tabby', 'tamara', 'mispay'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setProvider(p)}
                    className={`min-h-[42px] rounded-xl text-xs font-bold ${
                      provider === p
                        ? 'bg-[var(--tint-blue)] text-white'
                        : 'bg-[var(--bg-grouped)] text-[var(--label-primary)]'
                    }`}
                  >
                    {providerLabel(p)}
                  </button>
                ))}
              </div>
            </div>

            <label className="block text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'merchant')}
              <input
                type="text"
                required
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder={isAr ? 'مثال: إكسترا، جرير، نون...' : 'e.g., Extra, Jarir, Noon...'}
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
              />
            </label>

            <label className="block text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'amount')} (SAR)
              <input
                type="number"
                inputMode="decimal"
                required
                min="1"
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="1200"
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
              />
            </label>

            {/* Installment Count + Tabby Pay Next Month (3rd) */}
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'bnplInstallmentsCount')}
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {([3, 4, 6, 12, 24] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => handleSelectChoice(cnt)}
                    className={`min-h-[42px] rounded-xl text-xs font-bold tabular-nums ${
                      planChoice === cnt
                        ? 'bg-[var(--tint-blue)] text-white'
                        : 'bg-[var(--bg-grouped)] text-[var(--label-primary)]'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => handleSelectChoice('pay_next_month')}
                className={`mt-2 min-h-[44px] w-full rounded-xl px-3 text-xs font-bold ${
                  planChoice === 'pay_next_month'
                    ? 'bg-[var(--tint-green)] text-white'
                    : 'bg-[var(--bg-grouped)] text-[var(--label-primary)]'
                }`}
              >
                {t(prefs.language, 'bnplPayNextMonthLabel')}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'bnplNextDue')}
                <input
                  type="date"
                  value={nextDueDateISO}
                  onChange={(e) => setNextDueDateISO(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'account')}
                <IosSelect
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  containerClassName="mt-1"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {isAr ? a.name : a.nameEn}
                    </option>
                  ))}
                </IosSelect>
              </label>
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
