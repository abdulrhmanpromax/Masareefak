import React, { useCallback, useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FolderEdit,
  Pencil,
  Plus,
  Scale,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Account,
  ImportanceLevel,
  LedgerSegment,
  Transaction,
  TransactionType,
} from '../types/finance';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { fromMinorUnits, toMinorUnits } from '../utils/accounting';
import {
  formatDateISO,
  formatFriendlyDate,
  formatMonthYear,
  formatNumber,
} from '../utils/hijri';
import {
  AccountEditorModal,
  PayCardModal,
  ReconcileBalanceModal,
} from '../components/AccountModals';
import { CategoryIcon } from '../components/CategoryIcon';
import { CurrencyAmount } from '../components/CurrencyAmount';
import { IosSelect } from '../components/IosSelect';
import { TransactionRow } from '../components/TransactionRow';

interface LedgerViewProps {
  onSelectTransaction: (tx: Transaction) => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({ onSelectTransaction }) => {
  const {
    prefs,
    accounts,
    categories,
    transactions,
    accountBalances,
    wealth,
    todayISO,
    bulkUpdateTransactionsCategory,
    bulkDeleteTransactions,
  } = useFinance();

  const isAr = prefs.language === 'ar';
  const [segment, setSegment] = useState<LedgerSegment>('transactions');

  // Bulk Edit state
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCategoryId, setBulkCategoryId] = useState('cat_groceries');

  // Search & Filters
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TransactionType | 'all'>('all');
  const [impFilter, setImpFilter] = useState<ImportanceLevel | 'all'>('all');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [accFilter, setAccFilter] = useState<string>('all');

  const toggleSelectId = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const exitBulkMode = () => {
    setBulkMode(false);
    setSelectedIds(new Set());
  };

  // Calendar state
  const nowDate = useMemo(() => new Date(), []);
  const [calYear, setCalYear] = useState(nowDate.getFullYear());
  const [calMonth, setCalMonth] = useState(nowDate.getMonth());
  const [selectedDayISO, setSelectedDayISO] = useState<string>(todayISO);

  // Account modals state
  const [reconcileAcc, setReconcileAcc] = useState<Account | null>(null);
  const [payCardAcc, setPayCardAcc] = useState<Account | null>(null);
  const [accountEditorOpen, setAccountEditorOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const hasFilters =
    query.trim() !== '' ||
    typeFilter !== 'all' ||
    impFilter !== 'all' ||
    catFilter !== 'all' ||
    accFilter !== 'all';

  const filteredTransactions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (impFilter !== 'all' && tx.importance !== impFilter) return false;
        if (catFilter !== 'all') {
          const matchesCat =
            tx.categoryId === catFilter ||
            Boolean(tx.splits?.some((s) => s.categoryId === catFilter));
          if (!matchesCat) return false;
        }
        if (accFilter !== 'all' && tx.accountId !== accFilter && tx.toAccountId !== accFilter) {
          return false;
        }
        if (q) {
          const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
          const haystack = [
            tx.merchant || '',
            tx.note || '',
            String(tx.amount),
            cat?.nameAr || '',
            cat?.nameEn || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) =>
        b.dateISO === a.dateISO
          ? b.createdAt.localeCompare(a.createdAt)
          : b.dateISO.localeCompare(a.dateISO)
      );
  }, [transactions, query, typeFilter, impFilter, catFilter, accFilter, catMap]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, { txs: Transaction[]; netMinor: number }>();
    for (const tx of filteredTransactions) {
      const entry = map.get(tx.dateISO) ?? { txs: [], netMinor: 0 };
      entry.txs.push(tx);
      const baseMinor = toMinorUnits(tx.convertedAmountBase);
      if (tx.type === 'expense') entry.netMinor -= baseMinor;
      else if (tx.type === 'income' || tx.type === 'refund') entry.netMinor += baseMinor;
      map.set(tx.dateISO, entry);
    }
    return Array.from(map.entries());
  }, [filteredTransactions]);

  // Calendar grid computation
  const calendarData = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const startWeekday = firstDay.getDay(); // 0=Sun

    const dailyMap = new Map<string, { expenseMinor: number; incomeMinor: number }>();
    const monthPrefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
    for (const tx of transactions) {
      if (!tx.dateISO.startsWith(monthPrefix)) continue;
      const cur = dailyMap.get(tx.dateISO) ?? { expenseMinor: 0, incomeMinor: 0 };
      const baseMinor = toMinorUnits(tx.convertedAmountBase);
      if (tx.type === 'expense') cur.expenseMinor += baseMinor;
      else if (tx.type === 'income') cur.incomeMinor += baseMinor;
      else if (tx.type === 'refund') cur.expenseMinor = Math.max(0, cur.expenseMinor - baseMinor);
      dailyMap.set(tx.dateISO, cur);
    }

    const cells: Array<{
      dateISO: string | null;
      dayNum: number | null;
      expense: number;
      income: number;
    }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateISO: null, dayNum: null, expense: 0, income: 0 });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = formatDateISO(new Date(calYear, calMonth, d, 12, 0, 0));
      const stat = dailyMap.get(iso);
      cells.push({
        dateISO: iso,
        dayNum: d,
        expense: stat ? fromMinorUnits(stat.expenseMinor) : 0,
        income: stat ? fromMinorUnits(stat.incomeMinor) : 0,
      });
    }
    return cells;
  }, [calYear, calMonth, transactions]);

  const selectedDayTransactions = useMemo(
    () =>
      transactions
        .filter((tx) => tx.dateISO === selectedDayISO)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [transactions, selectedDayISO]
  );

  const weekdayLabels = isAr
    ? ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const shiftMonth = (delta: number) => {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
  };

  return (
    <div className="space-y-4">
      {/* iOS Segmented Control */}
      <div
        className="mx-auto grid max-w-lg grid-cols-3 gap-1 rounded-2xl bg-[var(--bg-tertiary)]/75 p-1"
        role="tablist"
        aria-label={t(prefs.language, 'tabLedger')}
      >
        {(
          [
            ['transactions', 'segTransactions'],
            ['calendar', 'segCalendar'],
            ['accounts', 'segAccounts'],
          ] as const
        ).map(([key, labelKey]) => {
          const active = segment === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSegment(key)}
              className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition-all whitespace-nowrap sm:text-sm ${
                active
                  ? 'bg-[var(--bg-card)] text-[var(--label-primary)] shadow-xs'
                  : 'text-[var(--label-secondary)]'
              }`}
            >
              {t(prefs.language, labelKey)}
            </button>
          );
        })}
      </div>

      {/* SEGMENT 1: TRANSACTIONS */}
      {segment === 'transactions' && (
        <div className="space-y-3.5">
          {/* Search Bar, Select Bulk Mode & Filter Controls */}
          <div className="ios-card space-y-3 rounded-3xl p-4">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  size={17}
                  className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--label-secondary)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t(prefs.language, 'searchPlaceholder')}
                  aria-label={t(prefs.language, 'search')}
                  className={`h-11 w-full rounded-xl bg-[var(--bg-grouped)] ps-10 ${
                    query ? 'pe-10' : 'pe-4'
                  } text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)] transition-shadow focus:ring-2 focus:ring-[var(--tint-blue)]`}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label={t(prefs.language, 'clearFilters')}
                    className="absolute end-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[var(--label-secondary)]"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => (bulkMode ? exitBulkMode() : setBulkMode(true))}
                className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  bulkMode
                    ? 'bg-[var(--tint-blue)] text-white'
                    : 'bg-[var(--bg-grouped)] text-[var(--tint-blue)] ring-1 ring-[var(--separator)]'
                }`}
              >
                <CheckSquare size={15} aria-hidden="true" />
                <span>{t(prefs.language, bulkMode ? 'bulkCancel' : 'bulkSelect')}</span>
              </button>
            </div>

            {/* Bulk Action Toolbar */}
            {bulkMode && (
              <div className="space-y-2.5 rounded-2xl bg-[var(--tint-blue)]/10 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[var(--tint-blue)]">
                    {t(prefs.language, 'bulkSelectedCount', {
                      count: formatNumber(selectedIds.size, prefs.language, prefs.numeralStyle, {
                        maximumFractionDigits: 0,
                      }),
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedIds.size === filteredTransactions.length) {
                        setSelectedIds(new Set());
                      } else {
                        setSelectedIds(new Set(filteredTransactions.map((tx) => tx.id)));
                      }
                    }}
                    className="min-h-[36px] rounded-xl bg-[var(--bg-card)] px-3 text-xs font-bold text-[var(--tint-blue)]"
                  >
                    {t(prefs.language, 'bulkSelectAll')}
                  </button>
                </div>

                {selectedIds.size > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <IosSelect
                      aria-label={t(prefs.language, 'bulkChangeCategory')}
                      value={bulkCategoryId}
                      onChange={(e) => setBulkCategoryId(e.target.value)}
                      containerClassName="flex-1"
                      className="bg-[var(--bg-card)]"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {isAr ? c.nameAr : c.nameEn}
                        </option>
                      ))}
                    </IosSelect>

                    <button
                      type="button"
                      onClick={async () => {
                        await bulkUpdateTransactionsCategory(Array.from(selectedIds), bulkCategoryId);
                        exitBulkMode();
                      }}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--tint-blue)] px-3.5 text-xs font-bold text-white whitespace-nowrap"
                    >
                      <FolderEdit size={15} aria-hidden="true" />
                      <span>{t(prefs.language, 'bulkChangeCategory')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await bulkDeleteTransactions(Array.from(selectedIds));
                        exitBulkMode();
                      }}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--tint-red)] px-3.5 text-xs font-bold text-white whitespace-nowrap"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      <span>{t(prefs.language, 'bulkDeleteSelected')}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Interactive filter controls: Row 1 balanced type pills, Row 2 native iOS selects */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {(
                  [
                    ['all', 'all'],
                    ['expense', 'typeExpense'],
                    ['income', 'typeIncome'],
                    ['transfer', 'typeTransfer'],
                    ['refund', 'typeRefund'],
                  ] as const
                ).map(([val, labelKey]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTypeFilter(val)}
                    className={`min-h-[38px] rounded-full px-2.5 text-xs font-semibold transition-colors whitespace-nowrap sm:px-3.5 ${
                      typeFilter === val
                        ? 'bg-[var(--tint-blue)] text-white shadow-2xs'
                        : 'bg-[var(--bg-grouped)] text-[var(--label-secondary)]'
                    }`}
                  >
                    {t(prefs.language, labelKey)}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <IosSelect
                  aria-label={t(prefs.language, 'filterImportance')}
                  value={impFilter}
                  onChange={(e) => setImpFilter(e.target.value as ImportanceLevel | 'all')}
                >
                  <option value="all">
                    {t(prefs.language, 'filterImportance')}: {t(prefs.language, 'all')}
                  </option>
                  <option value="essential">{t(prefs.language, 'impEssential')}</option>
                  <option value="normal">{t(prefs.language, 'impNormal')}</option>
                  <option value="non_essential">{t(prefs.language, 'impNonEssential')}</option>
                </IosSelect>

                <IosSelect
                  aria-label={t(prefs.language, 'filterCategory')}
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                >
                  <option value="all">
                    {t(prefs.language, 'filterCategory')}: {t(prefs.language, 'all')}
                  </option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isAr ? c.nameAr : c.nameEn}
                    </option>
                  ))}
                </IosSelect>

                <IosSelect
                  aria-label={t(prefs.language, 'filterAccount')}
                  value={accFilter}
                  onChange={(e) => setAccFilter(e.target.value)}
                  containerClassName="col-span-2 sm:col-span-1"
                >
                  <option value="all">
                    {t(prefs.language, 'filterAccount')}: {t(prefs.language, 'all')}
                  </option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {isAr ? a.name : a.nameEn}
                    </option>
                  ))}
                </IosSelect>
              </div>

              {hasFilters && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setTypeFilter('all');
                      setImpFilter('all');
                      setCatFilter('all');
                      setAccFilter('all');
                    }}
                    className="min-h-[36px] rounded-xl bg-[var(--tint-red)]/10 px-3 text-xs font-semibold text-[var(--tint-red)]"
                  >
                    {t(prefs.language, 'clearFilters')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Date-Grouped Transactions */}
          {groupedByDate.length === 0 ? (
            <div className="ios-card rounded-3xl px-6 py-12 text-center text-sm text-[var(--label-secondary)]">
              {t(prefs.language, 'noMatchingTransactions')}
            </div>
          ) : (
            <div className="space-y-3">
              {groupedByDate.map(([dateISO, group]) => (
                <div key={dateISO} className="space-y-1.5">
                  <div className="flex items-center justify-between px-2 text-xs">
                    <span className="font-bold text-[var(--label-secondary)]">
                      {formatFriendlyDate(dateISO, prefs.language, prefs.numeralStyle, todayISO)}
                    </span>
                    <CurrencyAmount
                      amount={fromMinorUnits(group.netMinor)}
                      currency="SAR"
                      lang={prefs.language}
                      numeralStyle={prefs.numeralStyle}
                      currencyDisplayMode={prefs.currencyDisplayMode}
                      privacyMasked={prefs.privacyMasked}
                      showSign
                      className={`font-semibold ${
                        group.netMinor >= 0
                          ? 'text-[var(--tint-green)]'
                          : 'text-[var(--label-secondary)]'
                      }`}
                    />
                  </div>
                  <div className="ios-card overflow-hidden rounded-3xl divide-y divide-[var(--separator)]">
                    {group.txs.map((tx) => (
                      <TransactionRow
                        key={tx.id}
                        tx={tx}
                        category={tx.categoryId ? catMap.get(tx.categoryId) : undefined}
                        account={accMap.get(tx.accountId)}
                        toAccount={tx.toAccountId ? accMap.get(tx.toAccountId) : undefined}
                        onSelect={onSelectTransaction}
                        selectable={bulkMode}
                        selected={selectedIds.has(tx.id)}
                        onToggleSelect={toggleSelectId}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SEGMENT 2: CALENDAR */}
      {segment === 'calendar' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="ios-card rounded-3xl p-4 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label={isAr ? 'الشهر السابق' : 'Previous month'}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-grouped)] text-[var(--label-primary)]"
              >
                <ChevronLeft size={18} className="rtl:-scale-x-100" />
              </button>
              <h2 className="text-base font-bold text-[var(--label-primary)]">
                {formatMonthYear(calYear, calMonth, prefs.language, prefs.numeralStyle)}
              </h2>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label={isAr ? 'الشهر التالي' : 'Next month'}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-grouped)] text-[var(--label-primary)]"
              >
                <ChevronRight size={18} className="rtl:-scale-x-100" />
              </button>
            </div>

            <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--label-secondary)]">
              {weekdayLabels.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarData.map((cell, idx) => {
                if (!cell.dateISO || !cell.dayNum) {
                  return <div key={`empty_${idx}`} className="min-h-[58px]" />;
                }
                const isSelected = cell.dateISO === selectedDayISO;
                const isToday = cell.dateISO === todayISO;
                return (
                  <button
                    key={cell.dateISO}
                    type="button"
                    onClick={() => setSelectedDayISO(cell.dateISO!)}
                    className={`flex min-h-[58px] min-w-0 flex-col items-center justify-start overflow-hidden rounded-2xl px-0.5 py-1.5 transition-colors sm:p-1.5 ${
                      isSelected
                        ? 'bg-[var(--tint-blue)] text-white'
                        : isToday
                          ? 'bg-[var(--tint-blue)]/12 text-[var(--tint-blue)]'
                          : 'bg-[var(--bg-grouped)]/60 text-[var(--label-primary)] hover:bg-[var(--bg-grouped)]'
                    }`}
                  >
                    <span className="text-xs font-bold tabular-nums">
                      {formatNumber(cell.dayNum, prefs.language, prefs.numeralStyle, {
                        maximumFractionDigits: 0,
                      })}
                    </span>
                    {cell.income > 0 && (
                      <span
                        className={`mt-0.5 max-w-full truncate text-[9px] font-semibold tabular-nums sm:text-[10px] ${
                          isSelected ? 'text-white/95' : 'text-[var(--tint-green)]'
                        }`}
                      >
                        {prefs.privacyMasked
                          ? '••'
                          : `+${formatNumber(cell.income, prefs.language, prefs.numeralStyle, {
                              maximumFractionDigits: 0,
                            })}`}
                      </span>
                    )}
                    {cell.expense > 0 && (
                      <span
                        className={`max-w-full truncate text-[9px] font-semibold tabular-nums sm:text-[10px] ${
                          isSelected ? 'text-white/95' : 'text-[var(--tint-red)]'
                        }`}
                      >
                        {prefs.privacyMasked
                          ? '••'
                          : `−${formatNumber(cell.expense, prefs.language, prefs.numeralStyle, {
                              maximumFractionDigits: 0,
                            })}`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 lg:col-span-5">
            <h3 className="px-1 text-sm font-bold text-[var(--label-primary)]">
              {t(prefs.language, 'selectedDayTransactions', {
                date: formatFriendlyDate(
                  selectedDayISO,
                  prefs.language,
                  prefs.numeralStyle,
                  todayISO
                ),
              })}
            </h3>
            <div className="ios-card overflow-hidden rounded-3xl">
              {selectedDayTransactions.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-[var(--label-secondary)]">
                  {t(prefs.language, 'noTransactionsOnDay')}
                </div>
              ) : (
                <div className="divide-y divide-[var(--separator)]">
                  {selectedDayTransactions.map((tx) => (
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
              )}
            </div>
          </div>
        </div>
      )}

      {/* SEGMENT 3: ACCOUNTS */}
      {segment === 'accounts' && (
        <div className="space-y-4">
          {/* Assets vs Liabilities Summary */}
          <div className="grid grid-cols-2 gap-3">
            <div className="ios-card rounded-3xl p-4">
              <div className="text-xs font-medium text-[var(--label-secondary)]">
                {t(prefs.language, 'totalAssets')}
              </div>
              <CurrencyAmount
                amount={wealth.totalAssetsSAR}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                className="mt-1 text-xl font-bold text-[var(--tint-green)] sm:text-2xl"
              />
            </div>

            <div className="ios-card rounded-3xl p-4">
              <div className="text-xs font-medium text-[var(--label-secondary)]">
                {t(prefs.language, 'totalLiabilities')}
              </div>
              <CurrencyAmount
                amount={wealth.totalCreditLiabilitiesSAR}
                currency="SAR"
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                privacyMasked={prefs.privacyMasked}
                className="mt-1 text-xl font-bold text-[var(--tint-orange)] sm:text-2xl"
              />
            </div>
          </div>

          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-[var(--label-primary)]">
              {t(prefs.language, 'segAccounts')}
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingAccount(null);
                setAccountEditorOpen(true);
              }}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--tint-blue)]/12 px-3 text-xs font-semibold text-[var(--tint-blue)]"
            >
              <Plus size={15} aria-hidden="true" />
              <span>{t(prefs.language, 'addAccount')}</span>
            </button>
          </div>

          {/* Account Cards Grid */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {accounts.map((acc) => {
              const liveBalance = accountBalances[acc.id] ?? acc.initialBalance;
              const isCredit = acc.type === 'credit_card';
              const used = isCredit ? Math.max(0, -liveBalance) : 0;
              const limit = acc.creditLimit || 10000;
              const utilPct = isCredit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
              const available = isCredit ? Math.max(0, limit - used) : liveBalance;

              const typeLabelKey =
                acc.type === 'cash'
                  ? 'accCash'
                  : acc.type === 'checking'
                    ? 'accChecking'
                    : acc.type === 'savings'
                      ? 'accSavings'
                      : acc.type === 'digital_wallet'
                        ? 'accDigitalWallet'
                        : 'accCreditCard';

              return (
                <article
                  key={acc.id}
                  className="ios-card flex flex-col justify-between rounded-3xl p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${acc.color} 15%, transparent)`,
                            color: acc.color,
                          }}
                        >
                          <CategoryIcon name={acc.icon} size={20} />
                        </div>
                        <div>
                          <h3 className="text-[15px] font-bold text-[var(--label-primary)]">
                            {isAr ? acc.name : acc.nameEn}
                          </h3>
                          <div className="text-xs text-[var(--label-secondary)]">
                            {t(prefs.language, typeLabelKey)} · {acc.currency}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingAccount(acc);
                          setAccountEditorOpen(true);
                        }}
                        aria-label={`${t(prefs.language, 'editAccount')} ${isAr ? acc.name : acc.nameEn}`}
                        className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--label-secondary)] hover:bg-[var(--bg-grouped)]"
                      >
                        <Pencil size={16} />
                      </button>
                    </div>

                    <div className="mt-4">
                      <CurrencyAmount
                        amount={liveBalance}
                        currency={acc.currency}
                        lang={prefs.language}
                        numeralStyle={prefs.numeralStyle}
                        currencyDisplayMode={prefs.currencyDisplayMode}
                        privacyMasked={prefs.privacyMasked}
                        className={`text-2xl font-bold ${
                          liveBalance < 0
                            ? 'text-[var(--tint-red)]'
                            : 'text-[var(--label-primary)]'
                        }`}
                      />
                    </div>

                    {/* Credit Card Utilization Bar */}
                    {isCredit && (
                      <div className="mt-3 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-[var(--label-secondary)]">
                          <span>
                            {t(prefs.language, 'creditUsed')}:{' '}
                            <strong className="text-[var(--label-primary)] tabular-nums">
                              {formatNumber(utilPct, prefs.language, prefs.numeralStyle, {
                                maximumFractionDigits: 0,
                              })}
                              %
                            </strong>
                          </span>
                          <span>
                            {t(prefs.language, 'creditAvailable')}:{' '}
                            <CurrencyAmount
                              amount={available}
                              currency={acc.currency}
                              lang={prefs.language}
                              numeralStyle={prefs.numeralStyle}
                              currencyDisplayMode={prefs.currencyDisplayMode}
                              privacyMasked={prefs.privacyMasked}
                              decimals={0}
                              className="font-semibold text-[var(--label-primary)]"
                            />
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-grouped)]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${utilPct}%`,
                              backgroundColor:
                                utilPct > 75 ? 'var(--tint-red)' : 'var(--tint-orange)',
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Account Actions: Reconcile Balance + Pay Card (for Credit Cards) */}
                  <div className={`ios-hairline-t mt-4 grid gap-2 pt-3 ${isCredit ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    <button
                      type="button"
                      onClick={() => setReconcileAcc(acc)}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-grouped)] px-3 text-xs font-semibold text-[var(--label-primary)] whitespace-nowrap active:opacity-80"
                    >
                      <Scale size={14} className="shrink-0" aria-hidden="true" />
                      <span>{t(prefs.language, 'reconcileBalance')}</span>
                    </button>

                    {isCredit && (
                      <button
                        type="button"
                        onClick={() => setPayCardAcc(acc)}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--tint-green)] px-3 text-xs font-semibold text-white whitespace-nowrap active:opacity-80"
                      >
                        <CreditCard size={14} className="shrink-0" aria-hidden="true" />
                        <span>{t(prefs.language, 'payCard')}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Modals */}
      <ReconcileBalanceModal
        account={reconcileAcc}
        onClose={() => setReconcileAcc(null)}
      />
      <PayCardModal
        cardAccount={payCardAcc}
        onClose={() => setPayCardAcc(null)}
      />
      <AccountEditorModal
        open={accountEditorOpen}
        editingAccount={editingAccount}
        onClose={() => setAccountEditorOpen(false)}
      />
    </div>
  );
};
