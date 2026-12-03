import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CalendarCheck,
  ChevronRight,
  Info,
  Pencil,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import type { QuickTemplate, Transaction } from '../types/finance';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { formatNumber } from '../utils/hijri';
import { CategoryIcon } from '../components/CategoryIcon';
import { CurrencyAmount } from '../components/CurrencyAmount';
import { QuickTemplateModal } from '../components/QuickTemplateModal';
import { SafeToSpendSheet } from '../components/SafeToSpendSheet';
import { TransactionRow } from '../components/TransactionRow';
import { TrueNetWorthModal } from '../components/TrueNetWorthSheet';

interface TodayViewProps {
  onSelectTransaction: (tx: Transaction) => void;
  onOpenQuickAdd: () => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  onSelectTransaction,
  onOpenQuickAdd,
}) => {
  const {
    prefs,
    settings,
    accounts,
    categories,
    transactions,
    quickTemplates,
    todayISO,
    wealth,
    trueNetWorth,
    upcoming72hItems,
    cycleMetrics,
    safeToSpend,
    dismissSampleBanner,
    clearSampleAndStartFresh,
    logPaydaySalary,
    logQuickTemplate,
    payNextBnplInstallment,
    confirmBillPayment,
  } = useFinance();

  const [safeSheetOpen, setSafeSheetOpen] = useState(false);
  const [netWorthModalOpen, setNetWorthModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<QuickTemplate | null>(null);
  const [confirmClearBanner, setConfirmClearBanner] = useState(false);

  const isAr = prefs.language === 'ar';
  const todayDayNum = new Date().getDate();
  const showPaydayBanner =
    todayDayNum === settings.paydayOfMonth && !cycleMetrics.hasSalaryInCycle;
  const showSampleBanner = settings.isSampleData && !settings.sampleBannerDismissed;

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const todaysTransactions = useMemo(
    () =>
      transactions
        .filter((tx) => tx.dateISO === todayISO)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [transactions, todayISO]
  );

  const recentFallback = useMemo(
    () =>
      [...transactions]
        .sort((a, b) =>
          b.dateISO === a.dateISO
            ? b.createdAt.localeCompare(a.createdAt)
            : b.dateISO.localeCompare(a.dateISO)
        )
        .slice(0, 6),
    [transactions]
  );

  const isOverDailySafe =
    safeToSpend.spentTodaySAR > safeToSpend.safeToSpendTodaySAR &&
    safeToSpend.spentTodaySAR > 0;

  return (
    <div className="space-y-4">
      {/* Dismissible Sample Data Banner */}
      {showSampleBanner && (
        <div className="ios-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <Info size={18} className="mt-0.5 shrink-0 text-[var(--tint-blue)]" aria-hidden="true" />
            <p className="flex-1 text-xs font-medium leading-relaxed text-[var(--label-primary)] sm:text-sm">
              {t(prefs.language, 'sampleBannerText')}
            </p>
            <button
              type="button"
              onClick={() => void dismissSampleBanner()}
              aria-label={t(prefs.language, 'sampleBannerDismiss')}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--label-secondary)] hover:bg-[var(--bg-grouped)] sm:hidden"
            >
              <X size={16} />
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!confirmClearBanner ? (
              <button
                type="button"
                onClick={() => setConfirmClearBanner(true)}
                className="min-h-[42px] w-full rounded-xl bg-[var(--tint-blue)] px-3.5 text-xs font-semibold text-white whitespace-nowrap active:opacity-85 sm:w-auto"
              >
                {t(prefs.language, 'sampleBannerClear')}
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  setConfirmClearBanner(false);
                  await clearSampleAndStartFresh();
                }}
                className="min-h-[42px] w-full rounded-xl bg-[var(--tint-red)] px-3.5 text-xs font-semibold text-white whitespace-nowrap active:opacity-85 sm:w-auto"
              >
                {t(prefs.language, 'confirm')}
              </button>
            )}
            <button
              type="button"
              onClick={() => void dismissSampleBanner()}
              aria-label={t(prefs.language, 'sampleBannerDismiss')}
              className="hidden h-10 w-10 items-center justify-center rounded-full text-[var(--label-secondary)] hover:bg-[var(--bg-grouped)] sm:flex"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Smart Payday Banner */}
      {showPaydayBanner && (
        <div className="ios-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--tint-green)]/15 text-[var(--tint-green)]">
              <CalendarCheck size={20} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold leading-snug text-[var(--label-primary)]">
                {t(prefs.language, 'paydayBannerTitle')}
              </div>
              <div className="mt-0.5 text-xs text-[var(--label-secondary)]">
                {t(prefs.language, 'paydayBannerSubtitle')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logPaydaySalary()}
            className="min-h-[44px] w-full rounded-2xl bg-[var(--tint-green)] px-4 text-xs font-bold text-white whitespace-nowrap active:opacity-85 sm:w-auto"
          >
            {t(prefs.language, 'paydayBannerAction')}
          </button>
        </div>
      )}

      {/* Upcoming 72h BNPL & Bills Banner */}
      {upcoming72hItems.length > 0 && (
        <section
          aria-label={t(prefs.language, 'upcoming72hTitle')}
          className="ios-card space-y-3 rounded-2xl p-4"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--tint-orange)]">
            <BellRing size={15} className="shrink-0" aria-hidden="true" />
            <span>{t(prefs.language, 'upcoming72hTitle')}</span>
          </div>
          <div className="divide-y divide-[var(--separator)]">
            {upcoming72hItems.map((item) => (
              <div
                key={`${item.kind}_${item.id}`}
                className="space-y-2.5 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold leading-snug text-[var(--label-primary)]">
                      {isAr ? item.titleAr : item.titleEn}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--label-secondary)]">
                      {item.daysUntilDue === 0
                        ? t(prefs.language, 'upcomingDueToday')
                        : t(prefs.language, 'upcomingDueInDays', {
                            days: formatNumber(item.daysUntilDue, prefs.language, prefs.numeralStyle, {
                              maximumFractionDigits: 0,
                            }),
                          })}{' '}
                      ·{' '}
                      <span dir="ltr" className="inline-block tabular-nums">
                        {item.dueDateISO}
                      </span>
                    </div>
                  </div>
                  <CurrencyAmount
                    amount={item.amountSAR}
                    currency="SAR"
                    lang={prefs.language}
                    numeralStyle={prefs.numeralStyle}
                    currencyDisplayMode={prefs.currencyDisplayMode}
                    privacyMasked={prefs.privacyMasked}
                    className="shrink-0 text-sm font-bold text-[var(--label-primary)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void (item.kind === 'bnpl'
                      ? payNextBnplInstallment(item.id)
                      : confirmBillPayment(item.id))
                  }
                  className="min-h-[40px] w-full rounded-xl bg-[var(--tint-orange)]/14 px-3.5 text-xs font-bold text-[var(--tint-orange)] whitespace-nowrap active:bg-[var(--tint-orange)]/24 sm:w-auto"
                >
                  {t(prefs.language, item.kind === 'bnpl' ? 'bnplPayNext' : 'billsConfirmPaid')}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Responsive Desktop 2-Column Top Grid / Mobile Single Column */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
        {/* Hero Balance Card */}
        <section
          aria-label={t(prefs.language, 'totalLiquidBalance')}
          className="ios-card flex flex-col justify-between rounded-3xl p-5 lg:col-span-7"
        >
          <div>
            <div className="text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'totalLiquidBalance')}
            </div>

            <div className="mt-1.5">
              <CurrencyAmount
                amount={wealth.totalLiquidSAR}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                className="text-4xl font-bold text-[var(--label-primary)]"
              />
            </div>

            <button
              type="button"
              onClick={() => setNetWorthModalOpen(true)}
              className="mt-1.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--bg-grouped)] px-2.5 py-1 text-xs text-[var(--label-secondary)] transition-colors hover:text-[var(--label-primary)]"
              aria-label={t(prefs.language, 'trueNetWorthTitle')}
            >
              <span>{t(prefs.language, 'trueNetWorthTitle')}:</span>
              <CurrencyAmount
                amount={trueNetWorth.trueNetWorthSAR}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                className="font-semibold text-[var(--label-primary)]"
              />
              <ChevronRight size={14} className="text-[var(--tint-blue)] rtl:-scale-x-100" aria-hidden="true" />
            </button>
          </div>

          {/* Cycle Income / Expense / Savings Rate clean metric strip */}
          <div className="ios-hairline-t mt-5 grid grid-cols-3 gap-2.5 pt-4">
            <div className="min-w-0">
              <div className="text-[11px] font-medium leading-snug text-[var(--label-secondary)] sm:text-xs">
                {t(prefs.language, 'cycleIncome')}
              </div>
              <CurrencyAmount
                amount={cycleMetrics.cycleIncomeSAR}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                decimals={0}
                className="mt-1 text-sm font-bold text-[var(--tint-green)] sm:text-base"
              />
            </div>

            <div className="min-w-0">
              <div className="text-[11px] font-medium leading-snug text-[var(--label-secondary)] sm:text-xs">
                {t(prefs.language, 'cycleExpense')}
              </div>
              <CurrencyAmount
                amount={cycleMetrics.netExpensesSAR}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                decimals={0}
                className="mt-1 text-sm font-bold text-[var(--tint-red)] sm:text-base"
              />
            </div>

            <div className="min-w-0">
              <div className="text-[11px] font-medium leading-snug text-[var(--label-secondary)] sm:text-xs">
                {t(prefs.language, 'savingsRate')}
              </div>
              <div className="mt-1 text-sm font-bold text-[var(--tint-blue)] tabular-nums sm:text-base">
                {prefs.privacyMasked
                  ? '••%'
                  : `${formatNumber(
                      cycleMetrics.savingsRatePercent,
                      prefs.language,
                      prefs.numeralStyle,
                      { maximumFractionDigits: 0 }
                    )}%`}
              </div>
            </div>
          </div>
        </section>

        {/* Safe-to-Spend Today Card (Tappable -> Math Breakdown Sheet) */}
        <button
          type="button"
          onClick={() => setSafeSheetOpen(true)}
          className="ios-card flex flex-col justify-between rounded-3xl p-5 text-start transition-colors hover:bg-[var(--bg-elevated)] active:opacity-90 lg:col-span-5"
          aria-label={t(prefs.language, 'safeToSpendToday')}
        >
          <div className="flex w-full items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'safeToSpendToday')}
              </div>
              <div className="mt-1.5">
                <CurrencyAmount
                  amount={safeToSpend.safeToSpendTodaySAR}
                  currency="SAR"
                  lang={prefs.language}
                  numeralStyle={prefs.numeralStyle}
                  currencyDisplayMode={prefs.currencyDisplayMode}
                  privacyMasked={prefs.privacyMasked}
                  className="text-3xl font-bold text-[var(--tint-blue)]"
                />
              </div>
            </div>
            <span className="flex items-center gap-1 text-xs font-semibold text-[var(--tint-blue)]">
              <span>{t(prefs.language, 'safeToSpendDetail')}</span>
              <ChevronRight size={15} className="rtl:-scale-x-100" aria-hidden="true" />
            </span>
          </div>

          <div className="mt-5 w-full space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--label-secondary)]">
              <span>
                {t(prefs.language, 'spentToday')}:{' '}
                <CurrencyAmount
                  amount={safeToSpend.spentTodaySAR}
                  currency="SAR"
                  lang={prefs.language}
                  numeralStyle={prefs.numeralStyle}
                  currencyDisplayMode={prefs.currencyDisplayMode}
                  privacyMasked={prefs.privacyMasked}
                  decimals={0}
                  className="font-semibold text-[var(--label-primary)]"
                />
              </span>
              <span
                className={`font-semibold ${
                  isOverDailySafe ? 'text-[var(--tint-red)]' : 'text-[var(--tint-green)]'
                }`}
              >
                {t(prefs.language, isOverDailySafe ? 'overDailySafe' : 'withinDailySafe')}
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-grouped)]">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${safeToSpend.todayProgressPercent}%`,
                  backgroundColor: isOverDailySafe ? 'var(--tint-red)' : 'var(--tint-blue)',
                }}
              />
            </div>

            <div className="text-xs text-[var(--label-secondary)]">
              {safeToSpend.remainingDays === 1
                ? t(prefs.language, 'dayLeftSingular')
                : t(prefs.language, 'daysLeftToPayday', {
                    days: formatNumber(
                      safeToSpend.remainingDays,
                      prefs.language,
                      prefs.numeralStyle,
                      { maximumFractionDigits: 0 }
                    ),
                  })}
            </div>
          </div>
        </button>
      </div>

      {/* 1-Tap Quick Expense Templates Strip */}
      <section aria-label={t(prefs.language, 'quickTemplates')} className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-[var(--label-primary)]">
            {t(prefs.language, 'quickTemplates')}
          </h2>
          <button
            type="button"
            onClick={() => {
              setEditingTemplate(null);
              setTemplateModalOpen(true);
            }}
            className="flex min-h-[40px] items-center gap-1 text-xs font-semibold text-[var(--tint-blue)]"
          >
            <Plus size={15} aria-hidden="true" />
            <span>{t(prefs.language, 'addTemplate')}</span>
          </button>
        </div>

        <div className="relative -mx-4">
          <div className="no-scrollbar flex items-center gap-2.5 overflow-x-auto px-4 pb-1 pe-8">
            {quickTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="ios-card flex shrink-0 items-center overflow-hidden rounded-2xl"
              >
                <button
                  type="button"
                  onClick={() => void logQuickTemplate(tpl)}
                  className="flex min-h-[48px] items-center gap-2.5 px-3.5 py-2 text-start transition-colors active:bg-[var(--bg-grouped)]"
                  aria-label={`${isAr ? tpl.titleAr : tpl.titleEn} ${tpl.amount} SAR`}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${tpl.color} 15%, transparent)`,
                      color: tpl.color,
                    }}
                  >
                    <CategoryIcon name={tpl.icon} size={16} />
                  </span>
                  <span className="text-xs font-semibold text-[var(--label-primary)] whitespace-nowrap">
                    {isAr ? tpl.titleAr : tpl.titleEn}
                  </span>
                  <CurrencyAmount
                    amount={tpl.amount}
                    currency="SAR"
                    lang={prefs.language}
                    numeralStyle={prefs.numeralStyle}
                    currencyDisplayMode={prefs.currencyDisplayMode}
                    privacyMasked={prefs.privacyMasked}
                    decimals={0}
                    className="text-xs font-bold text-[var(--tint-blue)]"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingTemplate(tpl);
                    setTemplateModalOpen(true);
                  }}
                  aria-label={`${t(prefs.language, 'editTemplate')} ${isAr ? tpl.titleAr : tpl.titleEn}`}
                  className="border-s border-[var(--separator)] flex h-12 w-10 items-center justify-center text-[var(--label-secondary)] hover:text-[var(--label-primary)]"
                >
                  <Pencil size={13} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          <div className="scroll-fade-end" aria-hidden="true" />
        </div>
      </section>

      {/* Today's Transactions List */}
      <section aria-label={t(prefs.language, 'todaysTransactions')} className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-[var(--label-primary)]">
            {todaysTransactions.length > 0
              ? t(prefs.language, 'todaysTransactions')
              : t(prefs.language, 'recentTransactions')}
          </h2>
          <span className="text-xs text-[var(--label-secondary)] tabular-nums">
            {formatNumber(
              todaysTransactions.length > 0 ? todaysTransactions.length : recentFallback.length,
              prefs.language,
              prefs.numeralStyle,
              { maximumFractionDigits: 0 }
            )}
          </span>
        </div>

        <div className="ios-card overflow-hidden rounded-3xl">
          {todaysTransactions.length > 0 ? (
            <div className="divide-y divide-[var(--separator)]">
              {todaysTransactions.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  tx={tx}
                  category={tx.categoryId ? catMap.get(tx.categoryId) : undefined}
                  account={accMap.get(tx.accountId)}
                  toAccount={tx.toAccountId ? accMap.get(tx.toAccountId) : undefined}
                  onSelect={onSelectTransaction}
                />
              ))}
            </div>
          ) : recentFallback.length > 0 ? (
            <div>
              <div className="ios-hairline-b px-4 py-3 text-xs text-[var(--label-secondary)]">
                {t(prefs.language, 'noTransactionsToday')}
              </div>
              <div className="divide-y divide-[var(--separator)]">
                {recentFallback.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    tx={tx}
                    category={tx.categoryId ? catMap.get(tx.categoryId) : undefined}
                    account={accMap.get(tx.accountId)}
                    toAccount={tx.toAccountId ? accMap.get(tx.toAccountId) : undefined}
                    onSelect={onSelectTransaction}
                    showDate
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--tint-blue)]/12 text-[var(--tint-blue)]">
                <Sparkles size={22} aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[var(--label-primary)]">
                {t(prefs.language, 'noTransactionsToday')}
              </p>
              <p className="mt-1 text-xs text-[var(--label-secondary)]">
                {t(prefs.language, 'noTransactionsHint')}
              </p>
              <button
                type="button"
                onClick={onOpenQuickAdd}
                className="mt-4 min-h-[44px] rounded-2xl bg-[var(--tint-blue)] px-5 text-xs font-semibold text-white"
              >
                {t(prefs.language, 'addTransaction')}
              </button>
            </div>
          )}
        </div>
      </section>

      <SafeToSpendSheet open={safeSheetOpen} onClose={() => setSafeSheetOpen(false)} />
      <TrueNetWorthModal
        open={netWorthModalOpen}
        onClose={() => setNetWorthModalOpen(false)}
      />
      <QuickTemplateModal
        open={templateModalOpen}
        editingTemplate={editingTemplate}
        onClose={() => setTemplateModalOpen(false)}
      />
    </div>
  );
};
