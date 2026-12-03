import test from 'node:test';
import assert from 'node:assert/strict';
import { BANK_SMS_SAMPLES, parseBankSms } from './smsParser';

test('parses Al Rajhi Arabic POS SMS and ignores balance-after & card digits', () => {
  const sample = BANK_SMS_SAMPLES.find((s) => s.id === 'alrajhi_pos_ar')!;
  const res = parseBankSms(sample.text);
  assert.equal(res.success, true);
  assert.equal(res.type, 'expense');
  assert.equal(res.amount, 148.5);
  assert.equal(res.currency, 'SAR');
  assert.equal(res.bankNameEn, 'Al Rajhi Bank');
  assert.equal(res.matchedCategoryId, 'cat_groceries');
  assert.match(res.merchant, /PANDA/i);
});

test('parses SNB Apple Pay English SMS and ignores OTP & available balance', () => {
  const sample = BANK_SMS_SAMPLES.find((s) => s.id === 'snb_applepay_en')!;
  const res = parseBankSms(sample.text);
  assert.equal(res.success, true);
  assert.equal(res.type, 'expense');
  assert.equal(res.amount, 34);
  assert.equal(res.currency, 'SAR');
  assert.equal(res.bankNameEn, 'SNB AlAhli');
  assert.equal(res.matchedCategoryId, 'cat_coffee');
  assert.match(res.merchant, /HALF MILLION/i);
});

test('parses Alinma Arabic salary deposit as income', () => {
  const sample = BANK_SMS_SAMPLES.find((s) => s.id === 'alinma_deposit_ar')!;
  const res = parseBankSms(sample.text);
  assert.equal(res.success, true);
  assert.equal(res.type, 'income');
  assert.equal(res.amount, 16500);
  assert.equal(res.currency, 'SAR');
  assert.equal(res.bankNameEn, 'Alinma Bank');
  assert.equal(res.matchedCategoryId, 'cat_salary');
});

test('handles Arabic-Indic digits and multi-currency AED SMS', () => {
  const sms = 'بنك الرياض: شراء بمبلغ ٢٥٠.٧٥ AED لدى JARIR BOOKSTORE. الرصيد المتبقي ٩٠٠٠ AED';
  const res = parseBankSms(sms);
  assert.equal(res.success, true);
  assert.equal(res.amount, 250.75);
  assert.equal(res.currency, 'AED');
  assert.equal(res.matchedCategoryId, 'cat_shopping');
});
