import React, { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import type { RecurringBill } from '../../types/finance';
import { useFinance } from '../../context/FinanceContext';
import { t } from '../../i18n/translations';
import { formatNumber } from '../../utils/hijri';
import { getBillMonthlyAndAnnualSAR } from '../../utils/planning';
import { CurrencyAmount } from '../CurrencyAmount';
import { IosSelect } from '../IosSelect';

export const BillsSection: React.FC = () => {
  const {
    prefs,
    accounts,
    recurringBills,
    activeCycle,
    saveRecurringBill,
    deleteRecurringBill,
    confirmBillPayment,
  } = useFinance();

  const isAr = prefs.language === 'ar';
  const [addOpen, setAddOpen] = useState(false);
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('1');
  const [frequency, setFrequency] = useState<RecurringBill['frequency']>('monthly');
  const [accountId, setAccountId] = useState(() => accounts[0]?.id ?? '');

  const totals = useMemo(() => {
    let monthly = 0;
    let annual = 0;
    for (const bill of recurringBills) {
      if (!bill.active) continue;
      const costs = getBillMonthlyAndAnnualSAR(bill);
      monthly += costs.monthlySAR;
      annual += costs.annualSAR;
    }
    return {
      monthly: Math.round(monthly * 100) / 100,
      annual: Math.round(annual * 100) / 100,
    };
  }, [recurringBills]);

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    const day = Math.min(28, Math.max(1, parseInt(dueDay, 10) || 1));
    if (!titleAr.trim() || !Number.isFinite(num) || num <= 0) return;

    const bill: RecurringBill = {
      id: `bill_${Date.now()}`,
      titleAr: titleAr.trim(),
      titleEn: titleEn.trim() || titleAr.trim(),
      amount: num,
      currency: 'SAR',
      dueDayOfMonth: day,
      frequency,
      categoryId: 'cat_bills',
      accountId: accountId || accounts[0]?.id || '',
      active: true,
    };

    await saveRecurringBill(bill);
    setTitleAr('');
    setTitleEn('');
    setAmount('');
    setDueDay('1');
    setFrequency('monthly');
    setAddOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Monthly vs Annualized Cost Summary */}
      <section className="ios-card rounded-3xl p-5">
        <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid flex-1 grid-cols-2 gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'billsMonthlyCost')}
              </div>
              <CurrencyAmount
                amount={totals.monthly}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                className="mt-1 text-xl font-bold text-[var(--label-primary)] sm:text-2xl"
              />
            </div>

            <div className="min-w-0 border-s border-[var(--separator)] ps-3">
              <div className="text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'billsAnnualCost')}
              </div>
              <CurrencyAmount
                amount={totals.annual}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                decimals={0}
                className="mt-1 text-xl font-bold text-[var(--tint-orange)] sm:text-2xl"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[var(--tint-blue)] px-4 text-xs font-bold text-white whitespace-nowrap active:opacity-85 sm:w-auto"
          >
            <Plus size={16} aria-hidden="true" />
            <span>{t(prefs.language, 'billsAdd')}</span>
          </button>
        </div>
      </section>

      {/* Recurring Bills List */}
      <div className="space-y-3">
        {recurringBills.map((bill) => {
          const costs = getBillMonthlyAndAnnualSAR(bill);
          const isPaid = bill.lastPaidCycleKey === activeCycle.cycleKey;
          const freqKey =
            bill.frequency === 'yearly'
              ? 'freqYearly'
              : bill.frequency === 'quarterly'
                ? 'freqQuarterly'
                : 'freqMonthly';

          return (
            <div key={bill.id} className="ios-card space-y-3 rounded-3xl p-4">
              {/* Row 1: Icon + Untruncated title + Bill amount */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--tint-orange)]/15 text-[var(--tint-orange)]">
                    <CalendarClock size={18} aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-bold leading-snug text-[var(--label-primary)]">
                      {isAr ? bill.titleAr : bill.titleEn}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--label-secondary)]">
                      {t(prefs.language, freqKey)} · {t(prefs.language, 'billsDueDay')}{' '}
                      {formatNumber(bill.dueDayOfMonth, prefs.language, prefs.numeralStyle, {
                        maximumFractionDigits: 0,
                      })}
                    </div>
                  </div>
                </div>

                <CurrencyAmount
                  amount={bill.amount}
                  currency={bill.currency}
                  lang={prefs.language}
                  numeralStyle={prefs.numeralStyle}
                  currencyDisplayMode={prefs.currencyDisplayMode}
                  privacyMasked={prefs.privacyMasked}
                  className="shrink-0 text-[15px] font-bold text-[var(--label-primary)]"
                />
              </div>

              {/* Row 2: Annualized cost bar */}
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--bg-grouped)] px-3 py-2 text-xs">
                <span className="font-medium text-[var(--label-secondary)]">
                  {t(prefs.language, 'billsAnnualCost')}
                </span>
                <CurrencyAmount
                  amount={costs.annualSAR}
                  currency="SAR"
                  lang={prefs.language}
                  numeralStyle={prefs.numeralStyle}
                  currencyDisplayMode={prefs.currencyDisplayMode}
                  privacyMasked={prefs.privacyMasked}
                  decimals={0}
                  className="font-bold text-[var(--tint-orange)]"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                {isPaid ? (
                  <div className="flex min-h-[42px] flex-1 items-center gap-1.5 rounded-2xl bg-[var(--tint-green)]/12 px-3.5 text-xs font-bold text-[var(--tint-green)]">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>{t(prefs.language, 'billsPaidThisCycle')}</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void confirmBillPayment(bill.id)}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--tint-green)]/14 px-4 text-xs font-bold text-[var(--tint-green)] active:bg-[var(--tint-green)]/25"
                  >
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>{t(prefs.language, 'billsConfirmPaid')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void deleteRecurringBill(bill.id)}
                  aria-label={`${t(prefs.language, 'delete')} ${isAr ? bill.titleAr : bill.titleEn}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-grouped)] text-[var(--tint-red)]"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Bill Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t(prefs.language, 'billsAdd')}
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleSaveBill}
            onClick={(e) => e.stopPropagation()}
            className="ios-elevated pb-safe w-full max-w-md space-y-4 rounded-t-3xl p-5 sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--label-primary)]">
                {t(prefs.language, 'billsAdd')}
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
                  placeholder="ألياف STC / شاهد"
                  className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'templateTitleEn')}
                <input
                  type="text"
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                  placeholder="STC Fiber / Shahid"
                  className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'amount')} (SAR)
                <input
                  type="number"
                  inputMode="decimal"
                  required
                  min="1"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="287.50"
                  className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'billsDueDay')}
                <input
                  type="number"
                  min="1"
                  max="28"
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'billsFrequency')}
                <IosSelect
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as RecurringBill['frequency'])}
                  containerClassName="mt-1"
                >
                  <option value="monthly">{t(prefs.language, 'freqMonthly')}</option>
                  <option value="quarterly">{t(prefs.language, 'freqQuarterly')}</option>
                  <option value="yearly">{t(prefs.language, 'freqYearly')}</option>
                </IosSelect>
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
