import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTransactionsCsv,
  isBackupReminderDue,
  neutralizeCsvCell,
  parseQuickAddUrlParams,
  validateBackupSnapshot,
} from './dataOwnership.ts';
import {
  createPinLockConfig,
  verifyPin,
  verifyRecoveryCode,
} from './pinSecurity.ts';
import type { Account, Category, Transaction } from '../types/finance.ts';

test('CSV export prepends UTF-8 BOM and neutralizes Excel formula injection', () => {
  assert.equal(neutralizeCsvCell('=HYPERLINK("http://evil")'), `"'=HYPERLINK(""http://evil"")"` );
  assert.equal(neutralizeCsvCell('+1+2'), `'+1+2`);
  assert.equal(neutralizeCsvCell('-CMD'), `'-CMD`);
  assert.equal(neutralizeCsvCell('@SUM(A1)'), `'@SUM(A1)`);
  assert.equal(neutralizeCsvCell('125.50', true), '125.50');

  const accounts: Account[] = [
    {
      id: 'acc_1',
      name: 'الراجحي',
      nameEn: 'Al Rajhi',
      type: 'checking',
      initialBalance: 1000,
      currency: 'SAR',
      color: '#007AFF',
      icon: 'Landmark',
      order: 1,
      includeInNetWorth: true,
    },
  ];
  const categories: Category[] = [
    {
      id: 'cat_coffee',
      nameAr: 'قهوة ومشروبات',
      nameEn: 'Coffee',
      type: 'expense',
      icon: 'Coffee',
      color: '#AF52DE',
      defaultImportance: 'non_essential',
    },
  ];
  const txs: Transaction[] = [
    {
      id: 'tx_1',
      type: 'expense',
      amount: 22,
      currency: 'SAR',
      convertedAmountBase: 22,
      accountId: 'acc_1',
      categoryId: 'cat_coffee',
      merchant: '=SUM(A1:A5)',
      note: 'قهوة مختصة، الرياض',
      dateISO: '2026-12-01',
      createdAt: '2026-12-01T10:00:00Z',
    },
  ];

  const csv = buildTransactionsCsv({ transactions: txs, accounts, categories, lang: 'ar' });
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.ok(csv.includes(`'=SUM(A1:A5)`));
  assert.ok(csv.includes('قهوة ومشروبات'));
});

test('Backup snapshot validation rejects corrupted files and accepts valid snapshots', () => {
  assert.equal(validateBackupSnapshot(null).ok, false);
  assert.equal(validateBackupSnapshot({ accounts: [] }).errorCode, 'MISSING_STORES');
  assert.equal(
    validateBackupSnapshot({
      accounts: [{ id: 'a1', name: 'Cash', type: 'cash', initialBalance: 0 }],
      transactions: [{ id: 't1', type: 'invalid_type', amount: 10, accountId: 'a1', dateISO: '2026-12-01' }],
      categories: [{ id: 'c1' }],
      settings: [{ id: 'app_settings' }],
    }).errorCode,
    'INVALID_RECORDS'
  );

  const valid = validateBackupSnapshot({
    exportedAt: '2026-12-01T00:00:00Z',
    dbName: 'MasareefakDB',
    dbVersion: 1,
    accounts: [{ id: 'a1', name: 'النقدي', nameEn: 'Cash', type: 'cash', initialBalance: 100 }],
    transactions: [
      {
        id: 't1',
        type: 'expense',
        amount: 45,
        currency: 'SAR',
        convertedAmountBase: 45,
        accountId: 'a1',
        dateISO: '2026-12-01',
        createdAt: '2026-12-01T08:00:00Z',
      },
    ],
    categories: [{ id: 'cat_food', nameAr: 'طعام', nameEn: 'Food', type: 'expense' }],
    settings: [{ id: 'app_settings', paydayOfMonth: 27 }],
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.summary?.transactions, 1);

  assert.equal(isBackupReminderDue(undefined, new Date('2026-12-10T00:00:00Z')), true);
  assert.equal(
    isBackupReminderDue('2026-12-01T00:00:00Z', new Date('2026-12-09T00:00:00Z')),
    true
  );
  assert.equal(
    isBackupReminderDue('2026-12-05T00:00:00Z', new Date('2026-12-09T00:00:00Z')),
    false
  );
});

test('iOS Shortcuts URL intake parses quickAdd=1 with SMS and explicit overrides', () => {
  assert.equal(parseQuickAddUrlParams('?amount=50'), null);

  const fromSms = parseQuickAddUrlParams(
    '?quickAdd=1&sms=' +
      encodeURIComponent('مصرف الراجحي: شراء عبر Apple Pay بمبلغ 34.50 SAR لدى Starbucks رصيدك 1200 SAR')
  );
  assert.ok(fromSms);
  assert.equal(fromSms.amount, 34.5);
  assert.equal(fromSms.mode, 'expense');
  assert.equal(fromSms.categoryId, 'cat_coffee');

  const direct = parseQuickAddUrlParams(
    '?quickAdd=1&amount=120.75&merchant=Jarir&type=expense&note=Book'
  );
  assert.ok(direct);
  assert.equal(direct.amount, 120.75);
  assert.equal(direct.merchant, 'Jarir');
  assert.equal(direct.note, 'Book');
});

test('Local PIN Lock hashes with salted SHA-256 and verifies PIN & 1-time recovery code', async () => {
  const { config, recoveryCodePlain } = await createPinLockConfig('2580', 4, 1);

  assert.match(recoveryCodePlain, /^MSRF-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.notEqual(config.pinHash, '2580');
  assert.equal(config.pinHash.length, 64);

  assert.equal(await verifyPin('2580', config), true);
  assert.equal(await verifyPin('0000', config), false);
  assert.equal(await verifyRecoveryCode(recoveryCodePlain, config), true);
  assert.equal(await verifyRecoveryCode(recoveryCodePlain.toLowerCase(), config), true);
  assert.equal(await verifyRecoveryCode('MSRF-WRONG-CODE', config), false);
});
