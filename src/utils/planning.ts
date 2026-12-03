import {
  CURRENCY_META,
  type Account,
  type BnplPlan,
  type Category,
  type DebtRecord,
  type ImportanceLevel,
  type Language,
  type RecurringBill,
  type Transaction,
} from '../types/finance';
import {
  computeCycleMetrics,
  convertToBaseSAR,
  fromMinorUnits,
  getActivePaydayCycle,
  isDateInCycle,
  toMinorUnits,
  type PaydayCycle,
} from './accounting';
import { formatDateISO, parseDateISO } from './hijri';

/* ---------- Payday Cycle Shifting (Current, Previous, Last 6 Cycles) ---------- */
export function getShiftedPaydayCycle(
  today: Date,
  paydayOfMonth: number,
  monthOffset: number
): PaydayCycle {
  const current = getActivePaydayCycle(today, paydayOfMonth);
  if (monthOffset === 0) return current;

  const baseStart = parseDateISO(current.startDateISO);
  const shiftedStart = new Date(
    baseStart.getFullYear(),
    baseStart.getMonth() + monthOffset,
    baseStart.getDate(),
    12,
    0,
    0
  );
  const shiftedNext = new Date(
    shiftedStart.getFullYear(),
    shiftedStart.getMonth() + 1,
    shiftedStart.getDate(),
    12,
    0,
    0
  );
  const shiftedEnd = new Date(shiftedNext);
  shiftedEnd.setDate(shiftedEnd.getDate() - 1);

  const msPerDay = 24 * 60 * 60 * 1000;
  const totalDays = Math.max(
    1,
    Math.round((shiftedNext.getTime() - shiftedStart.getTime()) / msPerDay)
  );
  const startDateISO = formatDateISO(shiftedStart);
  return {
    startDateISO,
    endDateISO: formatDateISO(shiftedEnd),
    nextPaydayISO: formatDateISO(shiftedNext),
    cycleKey: startDateISO.slice(0, 7),
    totalDays,
    remainingDays: 0,
    elapsedDays: totalDays,
  };
}

export type InsightsRange = 'current' | 'previous' | 'last3';

export function getTransactionsForInsightsRange(
  transactions: Transaction[],
  today: Date,
  paydayOfMonth: number,
  range: InsightsRange
): { transactions: Transaction[]; startDateISO: string; endDateISO: string } {
  const current = getActivePaydayCycle(today, paydayOfMonth);
  if (range === 'current') {
    return {
      transactions: transactions.filter((tx) => isDateInCycle(tx.dateISO, current)),
      startDateISO: current.startDateISO,
      endDateISO: current.endDateISO,
    };
  }
  const prev = getShiftedPaydayCycle(today, paydayOfMonth, -1);
  if (range === 'previous') {
    return {
      transactions: transactions.filter((tx) => isDateInCycle(tx.dateISO, prev)),
      startDateISO: prev.startDateISO,
      endDateISO: prev.endDateISO,
    };
  }
  const twoBack = getShiftedPaydayCycle(today, paydayOfMonth, -2);
  return {
    transactions: transactions.filter(
      (tx) => tx.dateISO >= twoBack.startDateISO && tx.dateISO <= current.endDateISO
    ),
    startDateISO: twoBack.startDateISO,
    endDateISO: current.endDateISO,
  };
}

/* ---------- True Net Worth Breakdown ---------- */
export interface TrueNetWorthBreakdown {
  liquidCashAndBankSAR: number;
  savingsAccountsSAR: number;
  goldValueSAR: number;
  moneyLentSAR: number;
  totalAssetsSAR: number;
  creditCardDebtSAR: number;
  activeBnplRemainingSAR: number;
  moneyBorrowedSAR: number;
  totalLiabilitiesSAR: number;
  trueNetWorthSAR: number;
}

export function computeTrueNetWorth(params: {
  accounts: Account[];
  balances: Record<string, number>;
  bnplPlans: BnplPlan[];
  debts: DebtRecord[];
  goldValueSAR?: number;
}): TrueNetWorthBreakdown {
  const { accounts, balances, bnplPlans, debts, goldValueSAR = 0 } = params;

  let liquidMinor = 0;
  let savingsMinor = 0;
  let creditCardDebtMinor = 0;

  for (const acc of accounts) {
    if (!acc.includeInNetWorth) continue;
    const bal = balances[acc.id] ?? acc.initialBalance;
    const baseMinor = toMinorUnits(convertToBaseSAR(bal, acc.currency));

    if (acc.type === 'credit_card') {
      if (baseMinor < 0) creditCardDebtMinor += Math.abs(baseMinor);
      else liquidMinor += baseMinor; // credit card overpayment
    } else if (acc.type === 'savings') {
      savingsMinor += baseMinor;
    } else {
      liquidMinor += baseMinor;
    }
  }

  let bnplRemainingMinor = 0;
  for (const p of bnplPlans) {
    if (!p.active) continue;
    const leftCount = Math.max(0, p.installmentCount - p.paidInstallments);
    bnplRemainingMinor += leftCount * toMinorUnits(p.installmentAmount);
  }

  let moneyLentMinor = 0;
  let moneyBorrowedMinor = 0;
  for (const d of debts) {
    if (d.settled || d.remainingAmount <= 0) continue;
    const baseMinor = toMinorUnits(convertToBaseSAR(d.remainingAmount, d.currency));
    if (d.direction === 'owed_to_me') moneyLentMinor += baseMinor;
    else moneyBorrowedMinor += baseMinor;
  }

  const goldMinor = Math.max(0, toMinorUnits(goldValueSAR));
  const totalAssetsMinor = liquidMinor + savingsMinor + goldMinor + moneyLentMinor;
  const totalLiabilitiesMinor = creditCardDebtMinor + bnplRemainingMinor + moneyBorrowedMinor;

  return {
    liquidCashAndBankSAR: fromMinorUnits(liquidMinor),
    savingsAccountsSAR: fromMinorUnits(savingsMinor),
    goldValueSAR: fromMinorUnits(goldMinor),
    moneyLentSAR: fromMinorUnits(moneyLentMinor),
    totalAssetsSAR: fromMinorUnits(totalAssetsMinor),
    creditCardDebtSAR: fromMinorUnits(creditCardDebtMinor),
    activeBnplRemainingSAR: fromMinorUnits(bnplRemainingMinor),
    moneyBorrowedSAR: fromMinorUnits(moneyBorrowedMinor),
    totalLiabilitiesSAR: fromMinorUnits(totalLiabilitiesMinor),
    trueNetWorthSAR: fromMinorUnits(totalAssetsMinor - totalLiabilitiesMinor),
  };
}

/* ---------- 50/30/20 Salary Allocator ---------- */
export function compute503020Allocation(
  monthlyIncomeSAR: number,
  categories: Category[]
): Record<string, number> {
  const expenseCats = categories.filter((c) => c.type === 'expense');
  const incomeMinor = Math.max(0, toMinorUnits(monthlyIncomeSAR));
  const needsBudgetMinor = Math.round(incomeMinor * 0.5);
  const wantsBudgetMinor = Math.round(incomeMinor * 0.3);

  const needsCats = expenseCats.filter((c) => c.defaultImportance === 'essential');
  const wantsCats = expenseCats.filter((c) => c.defaultImportance !== 'essential');

  const weights: Record<string, number> = {
    cat_housing: 42,
    cat_groceries: 24,
    cat_bills: 14,
    cat_fuel: 12,
    cat_health: 8,
    cat_dining: 36,
    cat_shopping: 34,
    cat_coffee: 18,
    cat_other: 12,
  };

  const result: Record<string, number> = {};

  const allocateGroup = (group: Category[], poolMinor: number) => {
    if (group.length === 0) return;
    const totalW = group.reduce((s, c) => s + (weights[c.id] ?? 10), 0);
    let distributed = 0;
    group.forEach((c, idx) => {
      const share =
        idx === group.length - 1
          ? poolMinor - distributed
          : Math.round((poolMinor * (weights[c.id] ?? 10)) / totalW);
      // Round to clean 10 SAR steps when possible, except last
      const rounded = idx === group.length - 1 ? share : Math.round(share / 1000) * 1000;
      distributed += rounded;
      result[c.id] = fromMinorUnits(Math.max(0, rounded));
    });
  };

  allocateGroup(needsCats, needsBudgetMinor);
  allocateGroup(wantsCats, wantsBudgetMinor);
  return result;
}

/* ---------- BNPL Cash-Flow Forecast & Next 3rd-of-Month Helper ---------- */
export function getNextThirdOfMonthISO(fromDate: Date): string {
  const y = fromDate.getFullYear();
  const m = fromDate.getMonth();
  // Tabby Pay Next Month always falls on the 3rd of next calendar month
  return formatDateISO(new Date(y, m + 1, 3, 12, 0, 0));
}

export interface BnplMonthBucket {
  monthKey: string; // YYYY-MM
  year: number;
  monthZeroBased: number;
  totalSAR: number;
  installmentCount: number;
}

export interface BnplForecastSummary {
  totalRemainingDebtSAR: number;
  activePlansCount: number;
  currentMonthCommitmentSAR: number;
  peakMonthlyCommitmentSAR: number;
  incomeLoadPercent: number;
  isHighLoad: boolean; // > 15% of monthly income
  months: BnplMonthBucket[];
}

export function computeBnplForecast(
  bnplPlans: BnplPlan[],
  today: Date,
  monthlyIncomeSAR: number
): BnplForecastSummary {
  const months: BnplMonthBucket[] = [];
  const monthMinorMap = new Map<string, { minor: number; count: number }>();

  for (let i = 0; i < 4; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() + i, 1, 12, 0, 0);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.push({
      monthKey: key,
      year: d.getFullYear(),
      monthZeroBased: d.getMonth(),
      totalSAR: 0,
      installmentCount: 0,
    });
    monthMinorMap.set(key, { minor: 0, count: 0 });
  }

  let totalRemainingMinor = 0;
  let activePlansCount = 0;

  for (const plan of bnplPlans) {
    if (!plan.active) continue;
    const remainingCount = Math.max(0, plan.installmentCount - plan.paidInstallments);
    if (remainingCount === 0) continue;

    activePlansCount += 1;
    const instMinor = toMinorUnits(plan.installmentAmount);
    totalRemainingMinor += remainingCount * instMinor;

    const firstDue = parseDateISO(plan.nextDueDateISO);
    for (let k = 0; k < remainingCount; k++) {
      const dueDate = new Date(
        firstDue.getFullYear(),
        firstDue.getMonth() + k,
        Math.min(28, firstDue.getDate()),
        12,
        0,
        0
      );
      const key = `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthMinorMap.get(key);
      if (bucket) {
        bucket.minor += instMinor;
        bucket.count += 1;
      }
    }
  }

  let peakMinor = 0;
  for (const m of months) {
    const entry = monthMinorMap.get(m.monthKey);
    if (entry) {
      m.totalSAR = fromMinorUnits(entry.minor);
      m.installmentCount = entry.count;
      if (entry.minor > peakMinor) peakMinor = entry.minor;
    }
  }

  const currentMonthMinor = monthMinorMap.get(months[0].monthKey)?.minor ?? 0;
  const incomeMinor = toMinorUnits(monthlyIncomeSAR);
  const referenceMinor = Math.max(currentMonthMinor, peakMinor);
  const incomeLoadPercent =
    incomeMinor > 0 ? Math.round((referenceMinor / incomeMinor) * 100) : 0;

  return {
    totalRemainingDebtSAR: fromMinorUnits(totalRemainingMinor),
    activePlansCount,
    currentMonthCommitmentSAR: fromMinorUnits(currentMonthMinor),
    peakMonthlyCommitmentSAR: fromMinorUnits(peakMinor),
    incomeLoadPercent,
    isHighLoad: incomeMinor > 0 && referenceMinor > Math.round(incomeMinor * 0.15),
    months,
  };
}

/* ---------- Upcoming 72h BNPL & Recurring Bills Detector (for Tab 1 Today Banner) ---------- */
export interface UpcomingDueItem {
  id: string;
  kind: 'bnpl' | 'bill';
  titleAr: string;
  titleEn: string;
  amountSAR: number;
  dueDateISO: string;
  daysUntilDue: number; // 0 = today, 1, 2, 3
}

export function getUpcomingDueWithin72Hours(
  today: Date,
  bnplPlans: BnplPlan[],
  recurringBills: RecurringBill[],
  activeCycleKey: string
): UpcomingDueItem[] {
  const todayNoon = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0);
  const msPerDay = 24 * 60 * 60 * 1000;
  const items: UpcomingDueItem[] = [];

  for (const plan of bnplPlans) {
    if (!plan.active || plan.paidInstallments >= plan.installmentCount) continue;
    const due = parseDateISO(plan.nextDueDateISO);
    const diffDays = Math.round((due.getTime() - todayNoon.getTime()) / msPerDay);
    if (diffDays >= 0 && diffDays <= 3) {
      items.push({
        id: plan.id,
        kind: 'bnpl',
        titleAr: `${plan.merchant} (${plan.provider === 'tabby' ? 'تابي' : plan.provider === 'tamara' ? 'تمارا' : plan.provider})`,
        titleEn: `${plan.merchant} (${plan.provider.toUpperCase()})`,
        amountSAR: plan.installmentAmount,
        dueDateISO: plan.nextDueDateISO,
        daysUntilDue: diffDays,
      });
    }
  }

  for (const bill of recurringBills) {
    if (!bill.active || bill.lastPaidCycleKey === activeCycleKey) continue;
    const candidates = [
      new Date(today.getFullYear(), today.getMonth(), Math.min(28, bill.dueDayOfMonth), 12, 0, 0),
      new Date(today.getFullYear(), today.getMonth() + 1, Math.min(28, bill.dueDayOfMonth), 12, 0, 0),
    ];
    for (const c of candidates) {
      const diffDays = Math.round((c.getTime() - todayNoon.getTime()) / msPerDay);
      if (diffDays >= 0 && diffDays <= 3) {
        items.push({
          id: bill.id,
          kind: 'bill',
          titleAr: bill.titleAr,
          titleEn: bill.titleEn,
          amountSAR: convertToBaseSAR(bill.amount, bill.currency),
          dueDateISO: formatDateISO(c),
          daysUntilDue: diffDays,
        });
        break;
      }
    }
  }

  return items.sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}

/* ---------- Recurring Bills Annualized Cost ---------- */
export function getBillMonthlyAndAnnualSAR(bill: RecurringBill): {
  monthlySAR: number;
  annualSAR: number;
} {
  const baseMinor = toMinorUnits(convertToBaseSAR(bill.amount, bill.currency));
  if (bill.frequency === 'yearly') {
    return {
      monthlySAR: fromMinorUnits(Math.round(baseMinor / 12)),
      annualSAR: fromMinorUnits(baseMinor),
    };
  }
  if (bill.frequency === 'quarterly') {
    return {
      monthlySAR: fromMinorUnits(Math.round(baseMinor / 3)),
      annualSAR: fromMinorUnits(baseMinor * 4),
    };
  }
  return {
    monthlySAR: fromMinorUnits(baseMinor),
    annualSAR: fromMinorUnits(baseMinor * 12),
  };
}

/* ---------- Qatta Group Splitter (Minimal Settlements) ---------- */
export interface QattaExpense {
  id: string;
  title: string;
  paidBy: string;
  amount: number;
  splitMode: 'equal' | 'custom';
  customShares?: Record<string, number>;
}

export interface QattaSettlement {
  from: string;
  to: string;
  amountSAR: number;
}

export interface QattaSummary {
  totalSAR: number;
  balancesSAR: Record<string, number>; // positive = owed money, negative = owes money
  settlements: QattaSettlement[];
}

export function computeQattaSettlements(
  participants: string[],
  expenses: QattaExpense[]
): QattaSummary {
  const netMinor: Record<string, number> = {};
  for (const p of participants) netMinor[p] = 0;

  let totalMinor = 0;
  for (const exp of expenses) {
    const amtMinor = toMinorUnits(exp.amount);
    if (amtMinor <= 0 || participants.length === 0) continue;
    totalMinor += amtMinor;

    if (exp.paidBy in netMinor) {
      netMinor[exp.paidBy] += amtMinor;
    }

    if (exp.splitMode === 'custom' && exp.customShares) {
      for (const p of participants) {
        const shareMinor = toMinorUnits(exp.customShares[p] ?? 0);
        netMinor[p] -= shareMinor;
      }
    } else {
      const baseShare = Math.floor(amtMinor / participants.length);
      let rem = amtMinor - baseShare * participants.length;
      for (const p of participants) {
        const extra = rem > 0 ? 1 : 0;
        if (rem > 0) rem -= 1;
        netMinor[p] -= baseShare + extra;
      }
    }
  }

  const debtors: Array<{ name: string; minor: number }> = [];
  const creditors: Array<{ name: string; minor: number }> = [];

  for (const p of participants) {
    const bal = netMinor[p] ?? 0;
    if (bal < 0) debtors.push({ name: p, minor: -bal });
    else if (bal > 0) creditors.push({ name: p, minor: bal });
  }

  debtors.sort((a, b) => b.minor - a.minor);
  creditors.sort((a, b) => b.minor - a.minor);

  const settlements: QattaSettlement[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const payMinor = Math.min(debtors[i].minor, creditors[j].minor);
    if (payMinor > 0) {
      settlements.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amountSAR: fromMinorUnits(payMinor),
      });
    }
    debtors[i].minor -= payMinor;
    creditors[j].minor -= payMinor;
    if (debtors[i].minor === 0) i++;
    if (creditors[j].minor === 0) j++;
  }

  const balancesSAR: Record<string, number> = {};
  for (const p of participants) {
    balancesSAR[p] = fromMinorUnits(netMinor[p] ?? 0);
  }

  return {
    totalSAR: fromMinorUnits(totalMinor),
    balancesSAR,
    settlements,
  };
}

export function formatQattaWhatsAppSummary(
  title: string,
  summary: QattaSummary,
  lang: Language
): string {
  if (lang === 'ar') {
    const lines = [
      `ملخص القطّة: ${title || 'طلعة الشباب'}`,
      `الإجمالي: ${summary.totalSAR.toFixed(2)} ر.س`,
      '',
      'التحويلات المطلوبة:',
      ...summary.settlements.map(
        (s) => `• ${s.from} يحول لـ ${s.to}: ${s.amountSAR.toFixed(2)} ر.س`
      ),
    ];
    if (summary.settlements.length === 0) {
      lines.push('• الحسابات متساوية ولا توجد تحويلات مطلوبة.');
    }
    return lines.join('\n');
  }
  const lines = [
    `Qatta Summary: ${title || 'Group Outing'}`,
    `Total: ${summary.totalSAR.toFixed(2)} SAR`,
    '',
    'Minimal Transfers:',
    ...summary.settlements.map((s) => `• ${s.from} -> ${s.to}: ${s.amountSAR.toFixed(2)} SAR`),
  ];
  if (summary.settlements.length === 0) {
    lines.push('• All shares are settled.');
  }
  return lines.join('\n');
}

/* ---------- Insights Analytics Helpers ---------- */
export interface SixCycleBarPoint {
  cycleKey: string;
  labelAr: string;
  labelEn: string;
  incomeSAR: number;
  expenseSAR: number;
}

export function computeLastSixCyclesBars(
  transactions: Transaction[],
  today: Date,
  paydayOfMonth: number
): SixCycleBarPoint[] {
  const points: SixCycleBarPoint[] = [];
  for (let offset = -5; offset <= 0; offset++) {
    const cycle = getShiftedPaydayCycle(today, paydayOfMonth, offset);
    const metrics = computeCycleMetrics(transactions, cycle);
    const startD = parseDateISO(cycle.startDateISO);
    const labelAr = new Intl.DateTimeFormat('ar-SA-u-nu-latn', { month: 'short' }).format(startD);
    const labelEn = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(startD);
    points.push({
      cycleKey: cycle.cycleKey,
      labelAr,
      labelEn,
      incomeSAR: metrics.cycleIncomeSAR,
      expenseSAR: metrics.netExpensesSAR,
    });
  }
  return points;
}

export interface CategoryMoMRow {
  categoryId: string;
  currentSAR: number;
  previousSAR: number;
  deltaSAR: number;
  pctChange: number | null; // null if previous was 0
}

export function computeMonthOverMonthCategories(
  transactions: Transaction[],
  today: Date,
  paydayOfMonth: number
): CategoryMoMRow[] {
  const curr = computeCycleMetrics(transactions, getActivePaydayCycle(today, paydayOfMonth));
  const prev = computeCycleMetrics(transactions, getShiftedPaydayCycle(today, paydayOfMonth, -1));

  const catIds = new Set([
    ...Object.keys(curr.categoryNetSpendSAR),
    ...Object.keys(prev.categoryNetSpendSAR),
  ]);

  const rows: CategoryMoMRow[] = [];
  for (const catId of catIds) {
    const cMinor = toMinorUnits(curr.categoryNetSpendSAR[catId] ?? 0);
    const pMinor = toMinorUnits(prev.categoryNetSpendSAR[catId] ?? 0);
    if (cMinor === 0 && pMinor === 0) continue;
    const deltaMinor = cMinor - pMinor;
    const pctChange = pMinor > 0 ? Math.round((deltaMinor / pMinor) * 100) : null;
    rows.push({
      categoryId: catId,
      currentSAR: fromMinorUnits(cMinor),
      previousSAR: fromMinorUnits(pMinor),
      deltaSAR: fromMinorUnits(deltaMinor),
      pctChange,
    });
  }

  return rows.sort((a, b) => b.currentSAR - a.currentSAR || b.previousSAR - a.previousSAR).slice(0, 6);
}

export interface HabitItem {
  name: string;
  count: number;
  totalSAR: number;
  avgSAR: number;
}

export function computeHabitFrequency(periodTransactions: Transaction[]): HabitItem[] {
  const map = new Map<string, { display: string; count: number; totalMinor: number }>();

  for (const tx of periodTransactions) {
    if (tx.type !== 'expense') continue;
    const label = (tx.merchant || tx.itemTag || '').trim();
    if (!label) continue;
    const key = label.toLowerCase();
    const cur = map.get(key) ?? { display: label, count: 0, totalMinor: 0 };
    cur.count += 1;
    cur.totalMinor += toMinorUnits(tx.convertedAmountBase);
    map.set(key, cur);
  }

  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || b.totalMinor - a.totalMinor)
    .slice(0, 6)
    .map((h) => ({
      name: h.display,
      count: h.count,
      totalSAR: fromMinorUnits(h.totalMinor),
      avgSAR: fromMinorUnits(Math.round(h.totalMinor / h.count)),
    }));
}

export function computeImportanceBreakdown(periodTransactions: Transaction[]): {
  essentialSAR: number;
  normalSAR: number;
  nonEssentialSAR: number;
  totalSAR: number;
  essentialPct: number;
  normalPct: number;
  nonEssentialPct: number;
} {
  const buckets: Record<ImportanceLevel, number> = {
    essential: 0,
    normal: 0,
    non_essential: 0,
  };

  for (const tx of periodTransactions) {
    const baseMinor = toMinorUnits(tx.convertedAmountBase);
    const imp: ImportanceLevel = tx.importance ?? 'normal';
    if (tx.type === 'expense') buckets[imp] += baseMinor;
    else if (tx.type === 'refund') buckets[imp] = Math.max(0, buckets[imp] - baseMinor);
  }

  const totalMinor = buckets.essential + buckets.normal + buckets.non_essential;
  return {
    essentialSAR: fromMinorUnits(buckets.essential),
    normalSAR: fromMinorUnits(buckets.normal),
    nonEssentialSAR: fromMinorUnits(buckets.non_essential),
    totalSAR: fromMinorUnits(totalMinor),
    essentialPct: totalMinor > 0 ? Math.round((buckets.essential / totalMinor) * 100) : 0,
    normalPct: totalMinor > 0 ? Math.round((buckets.normal / totalMinor) * 100) : 0,
    nonEssentialPct: totalMinor > 0 ? Math.round((buckets.non_essential / totalMinor) * 100) : 0,
  };
}

/* ---------- Zakat & Gold/Silver Calculator ---------- */
export interface ZakatInput {
  cashAndSavingsSAR: number;
  gold24kGrams: number;
  gold21kGrams: number;
  gold18kGrams: number;
  silverGrams: number;
  receivablesSAR: number;
  immediateDebtsSAR: number;
  gold24kPricePerGramSAR: number;
  silverPricePerGramSAR: number;
  calendar: 'hijri' | 'gregorian';
}

export interface ZakatResult {
  pureGold24kGrams: number;
  goldValueSAR: number;
  silverValueSAR: number;
  grossZakatableAssetsSAR: number;
  netZakatableWealthSAR: number;
  nisabThresholdSAR: number; // 85g pure 24K gold
  isAboveNisab: boolean;
  ratePercent: number; // 2.5% Hijri or 2.577% Gregorian
  zakatDueSAR: number;
}

export function calculateZakat(input: ZakatInput): ZakatResult {
  const g24 = Math.max(0, input.gold24kGrams || 0);
  const g21 = Math.max(0, input.gold21kGrams || 0);
  const g18 = Math.max(0, input.gold18kGrams || 0);
  const silverG = Math.max(0, input.silverGrams || 0);

  const pureGold24kGrams =
    Math.round((g24 + g21 * (21 / 24) + g18 * (18 / 24)) * 1000) / 1000;

  const goldPrice = Math.max(0, input.gold24kPricePerGramSAR || 0);
  const silverPrice = Math.max(0, input.silverPricePerGramSAR || 0);

  const goldValueMinor = toMinorUnits(pureGold24kGrams * goldPrice);
  const silverValueMinor = toMinorUnits(silverG * silverPrice);
  const cashMinor = Math.max(0, toMinorUnits(input.cashAndSavingsSAR || 0));
  const receivablesMinor = Math.max(0, toMinorUnits(input.receivablesSAR || 0));
  const debtsMinor = Math.max(0, toMinorUnits(input.immediateDebtsSAR || 0));

  const grossMinor = cashMinor + goldValueMinor + silverValueMinor + receivablesMinor;
  const netMinor = Math.max(0, grossMinor - debtsMinor);
  const nisabMinor = toMinorUnits(85 * goldPrice);
  const isAboveNisab = nisabMinor > 0 && netMinor >= nisabMinor;
  const ratePercent = input.calendar === 'hijri' ? 2.5 : 2.577;
  const zakatDueMinor = isAboveNisab ? Math.round(netMinor * (ratePercent / 100)) : 0;

  return {
    pureGold24kGrams,
    goldValueSAR: fromMinorUnits(goldValueMinor),
    silverValueSAR: fromMinorUnits(silverValueMinor),
    grossZakatableAssetsSAR: fromMinorUnits(grossMinor),
    netZakatableWealthSAR: fromMinorUnits(netMinor),
    nisabThresholdSAR: fromMinorUnits(nisabMinor),
    isAboveNisab,
    ratePercent,
    zakatDueSAR: fromMinorUnits(zakatDueMinor),
  };
}

/**
 * Helper to compute category spend for any subset of transactions (for Insights Donut chart).
 */
export function computeCategorySpendFromTransactions(
  periodTransactions: Transaction[],
  allTransactions: Transaction[]
): Record<string, number> {
  const txById = new Map(allTransactions.map((tx) => [tx.id, tx]));
  const catMinor: Record<string, number> = {};

  for (const tx of periodTransactions) {
    const baseMinor = toMinorUnits(tx.convertedAmountBase);
    if (tx.type === 'expense') {
      if (tx.splits && tx.splits.length > 0) {
        const rate = CURRENCY_META[tx.currency]?.rateToSAR ?? 1;
        for (const sp of tx.splits) {
          catMinor[sp.categoryId] =
            (catMinor[sp.categoryId] ?? 0) + Math.round(toMinorUnits(sp.amount) * rate);
        }
      } else if (tx.categoryId) {
        catMinor[tx.categoryId] = (catMinor[tx.categoryId] ?? 0) + baseMinor;
      }
    } else if (tx.type === 'refund') {
      const targetCat =
        tx.categoryId ||
        (tx.linkedTransactionId ? txById.get(tx.linkedTransactionId)?.categoryId : undefined);
      if (targetCat) {
        catMinor[targetCat] = Math.max(0, (catMinor[targetCat] ?? 0) - baseMinor);
      }
    }
  }

  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(catMinor)) {
    if (v > 0) out[k] = fromMinorUnits(v);
  }
  return out;
}
