import {
  CURRENCY_META,
  type Account,
  type BnplPlan,
  type CurrencyCode,
  type RecurringBill,
  type Transaction,
  type TransactionSplit,
} from '../types/finance';
import { formatDateISO, parseDateISO } from './hijri';

/**
 * Halala Integer Precision:
 * Convert major currency units (e.g. 18.50 SAR) to integer minor units (1850 halalas).
 */
export function toMinorUnits(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100);
}

/**
 * Convert integer minor units (halalas) back to standard 2-decimal major units.
 */
export function fromMinorUnits(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor) / 100;
}

/**
 * Convert an amount in a given currency to base SAR using integer-safe math.
 */
export function convertToBaseSAR(amount: number, currency: CurrencyCode): number {
  const rate = CURRENCY_META[currency]?.rateToSAR ?? 1;
  return fromMinorUnits(Math.round(toMinorUnits(amount) * rate));
}

/**
 * Validate split transaction lines using strict Halala integer precision.
 */
export function validateSplits(
  totalAmount: number,
  splits: TransactionSplit[]
): {
  valid: boolean;
  totalMinor: number;
  sumMinor: number;
  remainingMinor: number;
} {
  const totalMinor = toMinorUnits(totalAmount);
  const sumMinor = splits.reduce((acc, s) => acc + toMinorUnits(s.amount), 0);
  const remainingMinor = totalMinor - sumMinor;
  const hasPositiveTotal = totalMinor > 0;
  const allValidLines =
    splits.length >= 2 &&
    splits.every((s) => Boolean(s.categoryId) && toMinorUnits(s.amount) > 0);
  return {
    valid: hasPositiveTotal && allValidLines && remainingMinor === 0,
    totalMinor,
    sumMinor,
    remainingMinor,
  };
}

/**
 * Deterministic Account Balance Derivation (Zero Drift):
 * Always derives live account balances from account.initialBalance + all linked transactions.
 *
 * Sign conventions:
 * - Standard accounts (cash, checking, savings, digital_wallet):
 *   - income: +amount
 *   - refund: +amount
 *   - expense: -amount
 *   - transfer: -amount on accountId, +amount on toAccountId
 *   - adjustment: +amount (amount can be positive or negative)
 * - Credit Card (`credit_card`):
 *   - Balance is stored as signed net balance (negative means amount owed / liability, 0 means paid off).
 *   - expense on credit_card: -amount (increases liability)
 *   - refund on credit_card: +amount (reduces liability)
 *   - transfer TO credit_card (Pay Card): +amount (reduces liability)
 *   - transfer FROM credit_card (cash advance): -amount
 *   - adjustment: +amount
 */
export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[]
): Record<string, number> {
  const minorMap: Record<string, number> = {};
  const currencyMap: Record<string, CurrencyCode> = {};

  for (const acc of accounts) {
    minorMap[acc.id] = toMinorUnits(acc.initialBalance);
    currencyMap[acc.id] = acc.currency;
  }

  for (const tx of transactions) {
    const amtMinor = toMinorUnits(tx.amount);
    if (tx.type === 'expense') {
      if (tx.accountId in minorMap) {
        minorMap[tx.accountId] -= amtMinor;
      }
    } else if (tx.type === 'income' || tx.type === 'refund') {
      if (tx.accountId in minorMap) {
        minorMap[tx.accountId] += amtMinor;
      }
    } else if (tx.type === 'adjustment') {
      if (tx.accountId in minorMap) {
        minorMap[tx.accountId] += amtMinor;
      }
    } else if (tx.type === 'transfer') {
      if (tx.accountId in minorMap) {
        minorMap[tx.accountId] -= amtMinor;
      }
      if (tx.toAccountId && tx.toAccountId in minorMap) {
        const fromCurr = tx.currency;
        const toCurr = currencyMap[tx.toAccountId] ?? fromCurr;
        if (fromCurr === toCurr) {
          minorMap[tx.toAccountId] += amtMinor;
        } else {
          const baseSar = convertToBaseSAR(tx.amount, fromCurr);
          const toRate = CURRENCY_META[toCurr]?.rateToSAR ?? 1;
          const convertedTo = Math.round((toMinorUnits(baseSar) / toRate));
          minorMap[tx.toAccountId] += convertedTo;
        }
      }
    }
  }

  const result: Record<string, number> = {};
  for (const acc of accounts) {
    result[acc.id] = fromMinorUnits(minorMap[acc.id] ?? 0);
  }
  return result;
}

/**
 * Compute aggregate Liquid Balance, Assets, Credit Card Liabilities, and Net Worth in base SAR.
 */
export function computeWealthSummary(
  accounts: Account[],
  balances: Record<string, number>
): {
  totalLiquidSAR: number;
  totalAssetsSAR: number;
  totalCreditLiabilitiesSAR: number;
  netWorthSAR: number;
} {
  let liquidMinor = 0;
  let assetsMinor = 0;
  let liabilitiesMinor = 0;
  let netWorthMinor = 0;

  for (const acc of accounts) {
    const bal = balances[acc.id] ?? acc.initialBalance;
    const balBaseMinor = toMinorUnits(convertToBaseSAR(bal, acc.currency));

    if (acc.type === 'credit_card') {
      // Negative balance on credit card represents debt owed
      if (balBaseMinor < 0) {
        liabilitiesMinor += Math.abs(balBaseMinor);
      }
    } else {
      assetsMinor += balBaseMinor;
      if (acc.type === 'cash' || acc.type === 'checking' || acc.type === 'digital_wallet') {
        liquidMinor += balBaseMinor;
      }
    }

    if (acc.includeInNetWorth) {
      netWorthMinor += balBaseMinor;
    }
  }

  return {
    totalLiquidSAR: fromMinorUnits(liquidMinor),
    totalAssetsSAR: fromMinorUnits(assetsMinor),
    totalCreditLiabilitiesSAR: fromMinorUnits(liabilitiesMinor),
    netWorthSAR: fromMinorUnits(netWorthMinor),
  };
}

export interface PaydayCycle {
  startDateISO: string;
  endDateISO: string;
  nextPaydayISO: string;
  cycleKey: string;
  totalDays: number;
  remainingDays: number;
  elapsedDays: number;
}

/**
 * Compute active Payday Cycle based on `paydayOfMonth` (1–28, default 27).
 * Example: if paydayOfMonth = 27 and today is Dec 1, cycle is Nov 27 -> Dec 26, next payday Dec 27.
 */
export function getActivePaydayCycle(today: Date, paydayOfMonth: number): PaydayCycle {
  const clampedPayday = Math.max(1, Math.min(28, Math.round(paydayOfMonth || 27)));
  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();

  let start: Date;
  let nextPayday: Date;

  if (d >= clampedPayday) {
    start = new Date(y, m, clampedPayday, 12, 0, 0);
    nextPayday = new Date(y, m + 1, clampedPayday, 12, 0, 0);
  } else {
    start = new Date(y, m - 1, clampedPayday, 12, 0, 0);
    nextPayday = new Date(y, m, clampedPayday, 12, 0, 0);
  }

  const end = new Date(nextPayday);
  end.setDate(end.getDate() - 1);

  const msPerDay = 24 * 60 * 60 * 1000;
  const todayNoon = new Date(y, m, d, 12, 0, 0);
  const totalDays = Math.max(1, Math.round((nextPayday.getTime() - start.getTime()) / msPerDay));
  const remainingDays = Math.max(1, Math.round((nextPayday.getTime() - todayNoon.getTime()) / msPerDay));
  const elapsedDays = Math.max(1, totalDays - remainingDays + 1);

  const startDateISO = formatDateISO(start);
  return {
    startDateISO,
    endDateISO: formatDateISO(end),
    nextPaydayISO: formatDateISO(nextPayday),
    cycleKey: startDateISO.slice(0, 7),
    totalDays,
    remainingDays,
    elapsedDays,
  };
}

export function isDateInCycle(dateISO: string, cycle: PaydayCycle): boolean {
  return dateISO >= cycle.startDateISO && dateISO <= cycle.endDateISO;
}

export interface CycleMetrics {
  cycleIncomeSAR: number;
  grossExpensesSAR: number;
  refundsSAR: number;
  netExpensesSAR: number;
  savingsRatePercent: number;
  hasSalaryInCycle: boolean;
  categoryNetSpendSAR: Record<string, number>;
}

/**
 * Anti-Double-Counting Cycle Aggregation:
 * - Transfers & Adjustments have ZERO impact on Income or Expense totals.
 * - Credit card purchases count as `expense`. Credit card payments are `transfer` (ignored here).
 * - Linked Refunds (`refund`) reduce net expenses & reduce the linked/target category net spend (never fake income).
 */
export function computeCycleMetrics(
  transactions: Transaction[],
  cycle: PaydayCycle
): CycleMetrics {
  let incomeMinor = 0;
  let expenseMinor = 0;
  let refundMinor = 0;
  let hasSalaryInCycle = false;
  const categoryMinor: Record<string, number> = {};

  const txById = new Map<string, Transaction>();
  for (const tx of transactions) {
    txById.set(tx.id, tx);
  }

  for (const tx of transactions) {
    if (!isDateInCycle(tx.dateISO, cycle)) continue;

    const baseMinor = toMinorUnits(
      tx.convertedAmountBase ?? convertToBaseSAR(tx.amount, tx.currency)
    );

    if (tx.type === 'income') {
      incomeMinor += baseMinor;
      if (tx.categoryId === 'cat_salary') {
        hasSalaryInCycle = true;
      }
    } else if (tx.type === 'expense') {
      expenseMinor += baseMinor;
      if (tx.splits && tx.splits.length > 0) {
        const rate = CURRENCY_META[tx.currency]?.rateToSAR ?? 1;
        for (const sp of tx.splits) {
          const spBaseMinor = Math.round(toMinorUnits(sp.amount) * rate);
          categoryMinor[sp.categoryId] = (categoryMinor[sp.categoryId] ?? 0) + spBaseMinor;
        }
      } else if (tx.categoryId) {
        categoryMinor[tx.categoryId] = (categoryMinor[tx.categoryId] ?? 0) + baseMinor;
      }
    } else if (tx.type === 'refund') {
      refundMinor += baseMinor;
      const targetCat =
        tx.categoryId ||
        (tx.linkedTransactionId ? txById.get(tx.linkedTransactionId)?.categoryId : undefined);
      if (targetCat) {
        categoryMinor[targetCat] = Math.max(0, (categoryMinor[targetCat] ?? 0) - baseMinor);
      }
    }
    // transfer & adjustment intentionally excluded from Income/Expense totals
  }

  const netExpenseMinor = Math.max(0, expenseMinor - refundMinor);
  const savingsRatePercent =
    incomeMinor > 0 ? Math.round(((incomeMinor - netExpenseMinor) / incomeMinor) * 100) : 0;

  const categoryNetSpendSAR: Record<string, number> = {};
  for (const [catId, minor] of Object.entries(categoryMinor)) {
    if (minor > 0) {
      categoryNetSpendSAR[catId] = fromMinorUnits(minor);
    }
  }

  return {
    cycleIncomeSAR: fromMinorUnits(incomeMinor),
    grossExpensesSAR: fromMinorUnits(expenseMinor),
    refundsSAR: fromMinorUnits(refundMinor),
    netExpensesSAR: fromMinorUnits(netExpenseMinor),
    savingsRatePercent,
    hasSalaryInCycle,
    categoryNetSpendSAR,
  };
}

export interface SafeToSpendBreakdown {
  cycleTargetSAR: number;
  upcomingBillsAndBnplSAR: number;
  netCycleExpensesSAR: number;
  remainingCycleBudgetSAR: number;
  remainingDays: number;
  safeToSpendTodaySAR: number;
  spentTodaySAR: number;
  todayProgressPercent: number;
  cycle: PaydayCycle;
}

/**
 * Calculate upcoming unpaid recurring bills & BNPL installments falling within the remaining days of the active cycle.
 */
export function computeUpcomingBillsAndBnplSAR(
  todayISO: string,
  cycle: PaydayCycle,
  recurringBills: RecurringBill[],
  bnplPlans: BnplPlan[]
): number {
  let upcomingMinor = 0;

  // Upcoming BNPL installments due between today and cycle end
  for (const plan of bnplPlans) {
    if (!plan.active || plan.paidInstallments >= plan.installmentCount) continue;
    if (plan.nextDueDateISO >= todayISO && plan.nextDueDateISO <= cycle.endDateISO) {
      upcomingMinor += toMinorUnits(plan.installmentAmount);
    }
  }

  // Upcoming recurring bills not yet marked paid for this cycle whose due date falls in [today, cycle.end]
  const startD = parseDateISO(cycle.startDateISO);
  const endD = parseDateISO(cycle.endDateISO);

  for (const bill of recurringBills) {
    if (!bill.active) continue;
    if (bill.lastPaidCycleKey === cycle.cycleKey) continue;

    // Check candidate due dates in start month and end month
    const candidates = [
      new Date(startD.getFullYear(), startD.getMonth(), Math.min(28, bill.dueDayOfMonth), 12, 0, 0),
      new Date(endD.getFullYear(), endD.getMonth(), Math.min(28, bill.dueDayOfMonth), 12, 0, 0),
    ];

    const dueInRemainder = candidates.some((dt) => {
      const iso = formatDateISO(dt);
      return iso >= todayISO && iso <= cycle.endDateISO;
    });

    if (dueInRemainder) {
      upcomingMinor += toMinorUnits(convertToBaseSAR(bill.amount, bill.currency));
    }
  }

  return fromMinorUnits(upcomingMinor);
}

/**
 * Safe-to-Spend Today:
 * RemainingDays = max(1, daysUntilNextPayday)
 * SafeToSpendToday = max(0, (CycleTarget - UpcomingBillsAndBNPL - NetCycleExpenses) / RemainingDays)
 */
export function calculateSafeToSpendToday(params: {
  today: Date;
  paydayOfMonth: number;
  monthlyIncomeTarget: number;
  transactions: Transaction[];
  recurringBills: RecurringBill[];
  bnplPlans: BnplPlan[];
}): SafeToSpendBreakdown {
  const { today, paydayOfMonth, monthlyIncomeTarget, transactions, recurringBills, bnplPlans } =
    params;
  const todayISO = formatDateISO(today);
  const cycle = getActivePaydayCycle(today, paydayOfMonth);
  const metrics = computeCycleMetrics(transactions, cycle);

  // Cycle target uses actual cycle income if logged and higher, otherwise monthlyIncomeTarget
  const cycleTargetMinor = toMinorUnits(
    Math.max(metrics.cycleIncomeSAR, monthlyIncomeTarget)
  );
  const upcomingMinor = toMinorUnits(
    computeUpcomingBillsAndBnplSAR(todayISO, cycle, recurringBills, bnplPlans)
  );
  const netCycleExpensesMinor = toMinorUnits(metrics.netExpensesSAR);

  const remainingCycleMinor = Math.max(
    0,
    cycleTargetMinor - upcomingMinor - netCycleExpensesMinor
  );
  const remainingDays = Math.max(1, cycle.remainingDays);
  const safeTodayMinor = Math.max(0, Math.floor(remainingCycleMinor / remainingDays));

  // Net spent today (expenses - refunds on todayISO)
  let spentTodayMinor = 0;
  for (const tx of transactions) {
    if (tx.dateISO !== todayISO) continue;
    const baseMinor = toMinorUnits(
      tx.convertedAmountBase ?? convertToBaseSAR(tx.amount, tx.currency)
    );
    if (tx.type === 'expense') spentTodayMinor += baseMinor;
    else if (tx.type === 'refund') spentTodayMinor -= baseMinor;
  }
  spentTodayMinor = Math.max(0, spentTodayMinor);

  const todayProgressPercent =
    safeTodayMinor > 0
      ? Math.min(100, Math.round((spentTodayMinor / safeTodayMinor) * 100))
      : spentTodayMinor > 0
        ? 100
        : 0;

  return {
    cycleTargetSAR: fromMinorUnits(cycleTargetMinor),
    upcomingBillsAndBnplSAR: fromMinorUnits(upcomingMinor),
    netCycleExpensesSAR: fromMinorUnits(netCycleExpensesMinor),
    remainingCycleBudgetSAR: fromMinorUnits(remainingCycleMinor),
    remainingDays,
    safeToSpendTodaySAR: fromMinorUnits(safeTodayMinor),
    spentTodaySAR: fromMinorUnits(spentTodayMinor),
    todayProgressPercent,
    cycle,
  };
}

/**
 * Calculate safe arithmetic expression for the inline calculator keypad.
 * Supports +, -, *, / with decimal numbers cleanly without eval().
 */
export function evaluateCalculatorExpression(expr: string): number | null {
  const normalized = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/[^0-9.+\-*/]/g, '');

  if (!normalized) return null;

  // Tokenize numbers and operators
  const tokens = normalized.match(/(\d+\.?\d*|\.\d+|[+\-*/])/g);
  if (!tokens || tokens.length === 0) return null;

  const values: number[] = [];
  const ops: string[] = [];

  const precedence = (op: string) => (op === '*' || op === '/' ? 2 : 1);
  const applyOp = (): boolean => {
    const op = ops.pop();
    const b = values.pop();
    const a = values.pop();
    if (op === undefined || a === undefined || b === undefined) return false;
    if (op === '+') values.push(a + b);
    else if (op === '-') values.push(a - b);
    else if (op === '*') values.push(a * b);
    else if (op === '/') {
      if (b === 0) return false;
      values.push(a / b);
    }
    return true;
  };

  let expectNumber = true;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (['+', '-', '*', '/'].includes(tok)) {
      if (expectNumber) {
        // Trailing or duplicate operator: ignore gracefully
        continue;
      }
      while (ops.length > 0 && precedence(ops[ops.length - 1]) >= precedence(tok)) {
        if (!applyOp()) return null;
      }
      ops.push(tok);
      expectNumber = true;
    } else {
      const num = parseFloat(tok);
      if (Number.isNaN(num)) return null;
      values.push(num);
      expectNumber = false;
    }
  }

  while (ops.length > 0) {
    if (!applyOp()) return null;
  }

  if (values.length !== 1 || !Number.isFinite(values[0])) return null;
  return fromMinorUnits(toMinorUnits(Math.max(0, values[0])));
}
