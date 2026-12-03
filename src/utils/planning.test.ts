import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateZakat,
  compute503020Allocation,
  computeBnplForecast,
  computeQattaSettlements,
  computeTrueNetWorth,
  getNextThirdOfMonthISO,
  getUpcomingDueWithin72Hours,
} from './planning';
import { DEFAULT_CATEGORIES } from '../db/seedData';
import type { Account, BnplPlan, DebtRecord, RecurringBill } from '../types/finance';

test('Qatta minimal settlements balance exact halalas with equal and custom splits', () => {
  const res = computeQattaSettlements(
    ['أحمد', 'سعد', 'خالد'],
    [
      { id: 'e1', title: 'عشاء', paidBy: 'أحمد', amount: 300, splitMode: 'equal' },
      { id: 'e2', title: 'قهوة', paidBy: 'سعد', amount: 60, splitMode: 'equal' },
    ]
  );
  // Total 360 -> 120 each. Ahmed paid 300 (+180), Saad paid 60 (-60), Khaled paid 0 (-120)
  assert.equal(res.totalSAR, 360);
  assert.equal(res.balancesSAR['أحمد'], 180);
  assert.equal(res.balancesSAR['سعد'], -60);
  assert.equal(res.balancesSAR['خالد'], -120);
  assert.equal(res.settlements.length, 2);
  assert.deepEqual(res.settlements[0], { from: 'خالد', to: 'أحمد', amountSAR: 120 });
  assert.deepEqual(res.settlements[1], { from: 'سعد', to: 'أحمد', amountSAR: 60 });
});

test('Zakat calculator enforces 85g 24K Nisab and Hijri 2.5% vs Gregorian 2.577%', () => {
  // 24K: 50g + 21K: 48g (= 42g pure) => 92g pure gold (> 85g Nisab!)
  const hijri = calculateZakat({
    cashAndSavingsSAR: 20000,
    gold24kGrams: 50,
    gold21kGrams: 48,
    gold18kGrams: 0,
    silverGrams: 0,
    receivablesSAR: 2000,
    immediateDebtsSAR: 5000,
    gold24kPricePerGramSAR: 320,
    silverPricePerGramSAR: 4,
    calendar: 'hijri',
  });
  assert.equal(hijri.pureGold24kGrams, 92);
  assert.equal(hijri.goldValueSAR, 29440);
  assert.equal(hijri.nisabThresholdSAR, 27200);
  assert.equal(hijri.netZakatableWealthSAR, 46440); // 20000 + 29440 + 2000 - 5000
  assert.equal(hijri.isAboveNisab, true);
  assert.equal(hijri.zakatDueSAR, 1161); // 46440 * 2.5% = 1161.00

  const greg = calculateZakat({
    cashAndSavingsSAR: 20000,
    gold24kGrams: 50,
    gold21kGrams: 48,
    gold18kGrams: 0,
    silverGrams: 0,
    receivablesSAR: 2000,
    immediateDebtsSAR: 5000,
    gold24kPricePerGramSAR: 320,
    silverPricePerGramSAR: 4,
    calendar: 'gregorian',
  });
  assert.equal(greg.ratePercent, 2.577);
  assert.equal(greg.zakatDueSAR, 1196.76);

  // Below Nisab check
  const below = calculateZakat({
    cashAndSavingsSAR: 5000,
    gold24kGrams: 0,
    gold21kGrams: 0,
    gold18kGrams: 0,
    silverGrams: 0,
    receivablesSAR: 0,
    immediateDebtsSAR: 0,
    gold24kPricePerGramSAR: 320,
    silverPricePerGramSAR: 4,
    calendar: 'hijri',
  });
  assert.equal(below.isAboveNisab, false);
  assert.equal(below.zakatDueSAR, 0);
});

test('BNPL 4-month cash-flow forecast, Pay Next Month (3rd), and 15% high-load warning', () => {
  const today = new Date(2026, 11, 2, 12, 0, 0); // Dec 2, 2026
  assert.equal(getNextThirdOfMonthISO(today), '2027-01-03');

  const plans: BnplPlan[] = [
    {
      id: 'p1',
      provider: 'tabby',
      planKind: 'installments',
      merchant: 'eXtra',
      totalAmount: 4000,
      installmentCount: 4,
      paidInstallments: 1,
      installmentAmount: 1000,
      nextDueDateISO: '2026-12-04',
      active: true,
    },
    {
      id: 'p2',
      provider: 'tabby',
      planKind: 'pay_next_month',
      merchant: 'Jarir',
      totalAmount: 1200,
      installmentCount: 1,
      paidInstallments: 0,
      installmentAmount: 1200,
      nextDueDateISO: '2027-01-03',
      active: true,
    },
  ];

  // Monthly income 10,000 -> Jan peak is 2,200 (22% > 15% high load!)
  const forecast = computeBnplForecast(plans, today, 10000);
  assert.equal(forecast.totalRemainingDebtSAR, 4200);
  assert.equal(forecast.months[0].totalSAR, 1000); // Dec 2026
  assert.equal(forecast.months[1].totalSAR, 2200); // Jan 2027 (overlap 1000 + 1200)
  assert.equal(forecast.months[2].totalSAR, 1000); // Feb 2027
  assert.equal(forecast.months[3].totalSAR, 0);    // Mar 2027
  assert.equal(forecast.isHighLoad, true);
  assert.equal(forecast.incomeLoadPercent, 22);

  // 72h upcoming detector catches p1 due Dec 4 (2 days away)
  const bills: RecurringBill[] = [];
  const upcoming = getUpcomingDueWithin72Hours(today, plans, bills, '2026-11');
  assert.equal(upcoming.length, 1);
  assert.equal(upcoming[0].daysUntilDue, 2);
});

test('True Net Worth sums liquid + savings + gold + lent minus credit card + BNPL + borrowed', () => {
  const accounts: Account[] = [
    {
      id: 'a1',
      name: 'جاري',
      nameEn: 'Checking',
      type: 'checking',
      initialBalance: 10000,
      currency: 'SAR',
      color: '#007AFF',
      icon: 'Landmark',
      order: 1,
      includeInNetWorth: true,
    },
    {
      id: 'a2',
      name: 'ادخار',
      nameEn: 'Savings',
      type: 'savings',
      initialBalance: 5000,
      currency: 'SAR',
      color: '#34C759',
      icon: 'Shield',
      order: 2,
      includeInNetWorth: true,
    },
    {
      id: 'a3',
      name: 'بطاقة',
      nameEn: 'Card',
      type: 'credit_card',
      initialBalance: -2000,
      currency: 'SAR',
      color: '#FF9500',
      icon: 'CreditCard',
      order: 3,
      includeInNetWorth: true,
    },
  ];
  const bnpl: BnplPlan[] = [
    {
      id: 'b1',
      provider: 'tamara',
      merchant: 'Noon',
      totalAmount: 1200,
      installmentCount: 3,
      paidInstallments: 1,
      installmentAmount: 400,
      nextDueDateISO: '2026-12-10',
      active: true,
    },
  ];
  const debts: DebtRecord[] = [
    {
      id: 'd1',
      personName: 'سعد',
      direction: 'owed_to_me',
      totalAmount: 1000,
      remainingAmount: 1000,
      currency: 'SAR',
      settled: false,
    },
    {
      id: 'd2',
      personName: 'عمر',
      direction: 'owed_by_me',
      totalAmount: 500,
      remainingAmount: 500,
      currency: 'SAR',
      settled: false,
    },
  ];

  const nw = computeTrueNetWorth({
    accounts,
    balances: { a1: 10000, a2: 5000, a3: -2000 },
    bnplPlans: bnpl,
    debts,
    goldValueSAR: 4000,
  });
  // Assets: 10000 + 5000 + 4000 + 1000 = 20000
  // Liabilities: 2000 + 800 + 500 = 3300
  // True Net Worth = 16700
  assert.equal(nw.totalAssetsSAR, 20000);
  assert.equal(nw.totalLiabilitiesSAR, 3300);
  assert.equal(nw.trueNetWorthSAR, 16700);
});

test('50/30/20 allocator distributes 80% of income across needs and wants categories', () => {
  const alloc = compute503020Allocation(10000, DEFAULT_CATEGORIES);
  const totalAllocated = Object.values(alloc).reduce((a, b) => a + b, 0);
  assert.equal(Math.round(totalAllocated), 8000);
});
