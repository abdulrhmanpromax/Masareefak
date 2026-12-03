import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSafeToSpendToday,
  computeAccountBalances,
  computeCycleMetrics,
  computeWealthSummary,
  evaluateCalculatorExpression,
  fromMinorUnits,
  getActivePaydayCycle,
  toMinorUnits,
  validateSplits,
} from './accounting';
import type { Account, BnplPlan, RecurringBill, Transaction } from '../types/finance';

test('Halala integer math eliminates floating point drift', () => {
  const sum = fromMinorUnits(toMinorUnits(0.1) + toMinorUnits(0.2));
  assert.equal(sum, 0.3);
  assert.equal(toMinorUnits(148.55), 14855);
  assert.equal(fromMinorUnits(14855), 148.55);
});

test('validateSplits enforces exact Halala equality', () => {
  const ok = validateSplits(100.3, [
    { categoryId: 'cat_groceries', amount: 60.1 },
    { categoryId: 'cat_coffee', amount: 40.2 },
  ]);
  assert.equal(ok.valid, true);
  assert.equal(ok.remainingMinor, 0);

  const bad = validateSplits(100, [
    { categoryId: 'cat_groceries', amount: 60 },
    { categoryId: 'cat_coffee', amount: 39.99 },
  ]);
  assert.equal(bad.valid, false);
  assert.equal(bad.remainingMinor, 1);
});

test('deterministic account balances & anti-double-counting for credit cards and refunds', () => {
  const accounts: Account[] = [
    {
      id: 'checking',
      name: 'الراجحي',
      nameEn: 'Al Rajhi',
      type: 'checking',
      initialBalance: 10000,
      currency: 'SAR',
      color: '#007AFF',
      icon: 'Landmark',
      order: 1,
      includeInNetWorth: true,
    },
    {
      id: 'card',
      name: 'بطاقة',
      nameEn: 'Card',
      type: 'credit_card',
      initialBalance: 0,
      currency: 'SAR',
      creditLimit: 10000,
      color: '#FF9500',
      icon: 'CreditCard',
      order: 2,
      includeInNetWorth: true,
    },
  ];

  const txs: Transaction[] = [
    // Credit card purchase: expense 500
    {
      id: 't1',
      type: 'expense',
      amount: 500,
      currency: 'SAR',
      convertedAmountBase: 500,
      accountId: 'card',
      categoryId: 'cat_shopping',
      dateISO: '2026-12-01',
      createdAt: '2026-12-01T10:00:00Z',
    },
    // Linked refund on card: 120 (reduces category net spend & card liability, NOT income)
    {
      id: 't2',
      type: 'refund',
      amount: 120,
      currency: 'SAR',
      convertedAmountBase: 120,
      accountId: 'card',
      categoryId: 'cat_shopping',
      linkedTransactionId: 't1',
      dateISO: '2026-12-01',
      createdAt: '2026-12-01T11:00:00Z',
    },
    // Credit card payment transfer: 380 from checking -> card (ZERO impact on expense/income)
    {
      id: 't3',
      type: 'transfer',
      amount: 380,
      currency: 'SAR',
      convertedAmountBase: 380,
      accountId: 'checking',
      toAccountId: 'card',
      dateISO: '2026-12-01',
      createdAt: '2026-12-01T12:00:00Z',
    },
    // Reconciliation adjustment +50 on checking (ZERO impact on expense/income)
    {
      id: 't4',
      type: 'adjustment',
      amount: 50,
      currency: 'SAR',
      convertedAmountBase: 50,
      accountId: 'checking',
      dateISO: '2026-12-01',
      createdAt: '2026-12-01T13:00:00Z',
    },
  ];

  const balances = computeAccountBalances(accounts, txs);
  assert.equal(balances.checking, 9670); // 10000 - 380 + 50
  assert.equal(balances.card, 0); // -500 + 120 + 380 = 0

  const wealth = computeWealthSummary(accounts, balances);
  assert.equal(wealth.totalLiquidSAR, 9670);
  assert.equal(wealth.totalCreditLiabilitiesSAR, 0);
  assert.equal(wealth.netWorthSAR, 9670);

  const cycle = getActivePaydayCycle(new Date(2026, 11, 1, 12, 0, 0), 27);
  assert.equal(cycle.startDateISO, '2026-11-27');
  assert.equal(cycle.endDateISO, '2026-12-26');
  assert.equal(cycle.nextPaydayISO, '2026-12-27');

  const metrics = computeCycleMetrics(txs, cycle);
  assert.equal(metrics.cycleIncomeSAR, 0); // refund + adjustment NEVER fake income
  assert.equal(metrics.netExpensesSAR, 380); // 500 - 120, card payment transfer NOT double-counted
  assert.equal(metrics.categoryNetSpendSAR.cat_shopping, 380);
});

test('Safe-to-Spend Today computes exact payday cycle formula', () => {
  const today = new Date(2026, 11, 17, 12, 0, 0); // Dec 17 -> 10 days until Dec 27
  const txs: Transaction[] = [
    {
      id: 'inc1',
      type: 'income',
      amount: 10000,
      currency: 'SAR',
      convertedAmountBase: 10000,
      accountId: 'checking',
      categoryId: 'cat_salary',
      dateISO: '2026-11-27',
      createdAt: '2026-11-27T06:00:00Z',
    },
    {
      id: 'exp1',
      type: 'expense',
      amount: 3000,
      currency: 'SAR',
      convertedAmountBase: 3000,
      accountId: 'checking',
      categoryId: 'cat_housing',
      dateISO: '2026-12-02',
      createdAt: '2026-12-02T10:00:00Z',
    },
  ];

  const bnplPlans: BnplPlan[] = [
    {
      id: 'b1',
      provider: 'tabby',
      merchant: 'eXtra',
      totalAmount: 1600,
      installmentCount: 4,
      paidInstallments: 2,
      installmentAmount: 400,
      nextDueDateISO: '2026-12-20',
      active: true,
    },
  ];

  const bills: RecurringBill[] = [
    {
      id: 'r1',
      titleAr: 'الكهرباء',
      titleEn: 'SEC',
      amount: 600,
      currency: 'SAR',
      categoryId: 'cat_bills',
      accountId: 'checking',
      dueDayOfMonth: 22,
      frequency: 'monthly',
      active: true,
    },
  ];

  const result = calculateSafeToSpendToday({
    today,
    paydayOfMonth: 27,
    monthlyIncomeTarget: 10000,
    transactions: txs,
    recurringBills: bills,
    bnplPlans,
  });

  // Remaining = (10000 - (400 + 600) - 3000) = 6000; remainingDays = 10 -> 600/day
  assert.equal(result.remainingDays, 10);
  assert.equal(result.upcomingBillsAndBnplSAR, 1000);
  assert.equal(result.netCycleExpensesSAR, 3000);
  assert.equal(result.remainingCycleBudgetSAR, 6000);
  assert.equal(result.safeToSpendTodaySAR, 600);
});

test('inline calculator safely evaluates arithmetic expressions', () => {
  assert.equal(evaluateCalculatorExpression('45+15'), 60);
  assert.equal(evaluateCalculatorExpression('100−25.5'), 74.5);
  assert.equal(evaluateCalculatorExpression('18×3'), 54);
  assert.equal(evaluateCalculatorExpression('90÷4'), 22.5);
  assert.equal(evaluateCalculatorExpression('10+5×2'), 20);
  assert.equal(evaluateCalculatorExpression('50÷0'), null);
});
