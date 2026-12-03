import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  CURRENCY_META,
  SUPPORTED_CURRENCIES,
  type Account,
  type AccountType,
  type CurrencyCode,
} from '../types/finance';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { fromMinorUnits, toMinorUnits } from '../utils/accounting';
import { CurrencyAmount } from './CurrencyAmount';
import { IosSelect } from './IosSelect';

/* ---------- Reconcile Balance Modal ---------- */
export const ReconcileBalanceModal: React.FC<{
  account: Account | null;
  onClose: () => void;
}> = ({ account, onClose }) => {
  const { prefs, accountBalances, reconcileAccountBalance } = useFinance();
  const [actualInput, setActualInput] = useState('');

  useEffect(() => {
    if (!account) return;
    const bal = accountBalances[account.id] ?? account.initialBalance;
    setActualInput(String(bal));
  }, [account, accountBalances]);

  if (!account) return null;

  const isAr = prefs.language === 'ar';
  const currentBal = accountBalances[account.id] ?? account.initialBalance;
  const parsed = parseFloat(actualInput);
  const diff = Number.isFinite(parsed)
    ? fromMinorUnits(toMinorUnits(parsed) - toMinorUnits(currentBal))
    : 0;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsed)) return;
    await reconcileAccountBalance(account.id, parsed);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t(prefs.language, 'reconcileBalance')}
      onClick={onClose}
    >
      <div
        className="ios-elevated w-full max-w-md space-y-4 rounded-3xl p-5 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--label-primary)]">
            {t(prefs.language, 'reconcileBalance')} · {isAr ? account.name : account.nameEn}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(prefs.language, 'close')}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--label-secondary)]"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs text-[var(--label-secondary)]">
          {t(prefs.language, 'reconcileHint')}
        </p>

        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-grouped)] px-4 py-3 text-sm">
            <span className="text-[var(--label-secondary)]">
              {t(prefs.language, 'currentBalance')}
            </span>
            <CurrencyAmount
              amount={currentBal}
              currency={account.currency}
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              className="font-bold text-[var(--label-primary)]"
            />
          </div>

          <label className="block text-xs font-medium text-[var(--label-secondary)]">
            {t(prefs.language, 'actualBankBalance')} ({account.currency})
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={actualInput}
              onChange={(e) => setActualInput(e.target.value)}
              className="mt-1.5 min-h-[48px] w-full rounded-2xl bg-[var(--bg-grouped)] px-4 text-lg font-bold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
            />
          </label>

          <div className="flex items-center justify-between text-sm">
            <span className="text-[var(--label-secondary)]">
              {t(prefs.language, 'differenceAmount')}
            </span>
            <CurrencyAmount
              amount={diff}
              currency={account.currency}
              lang={prefs.language}
              numeralStyle={prefs.numeralStyle}
              currencyDisplayMode={prefs.currencyDisplayMode}
              showSign
              className={`font-bold ${
                diff === 0
                  ? 'text-[var(--label-secondary)]'
                  : diff > 0
                    ? 'text-[var(--tint-green)]'
                    : 'text-[var(--tint-red)]'
              }`}
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] flex-1 rounded-2xl bg-[var(--bg-tertiary)] text-sm font-semibold text-[var(--label-primary)]"
            >
              {t(prefs.language, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={!Number.isFinite(parsed) || diff === 0}
              className={`min-h-[48px] flex-1 rounded-2xl text-sm font-semibold text-white ${
                Number.isFinite(parsed) && diff !== 0
                  ? 'bg-[var(--tint-blue)]'
                  : 'cursor-not-allowed bg-[var(--tint-blue)]/40'
              }`}
            >
              {t(prefs.language, 'confirm')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------- Pay Credit Card Modal ---------- */
export const PayCardModal: React.FC<{
  cardAccount: Account | null;
  onClose: () => void;
}> = ({ cardAccount, onClose }) => {
  const { prefs, accounts, accountBalances, payCreditCard } = useFinance();
  const sourceAccounts = accounts.filter((a) => a.id !== cardAccount?.id && a.type !== 'credit_card');

  const [fromId, setFromId] = useState('');
  const [amountInput, setAmountInput] = useState('');

  useEffect(() => {
    if (!cardAccount) return;
    const bal = accountBalances[cardAccount.id] ?? cardAccount.initialBalance;
    const owed = bal < 0 ? Math.abs(bal) : 0;
    setAmountInput(owed > 0 ? String(owed) : '');
    setFromId(sourceAccounts[0]?.id || '');
  }, [cardAccount, accountBalances]);

  if (!cardAccount) return null;

  const isAr = prefs.language === 'ar';
  const parsed = parseFloat(amountInput);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromId || !Number.isFinite(parsed) || parsed <= 0) return;
    await payCreditCard(fromId, cardAccount.id, parsed);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t(prefs.language, 'payCardTitle')}
      onClick={onClose}
    >
      <div
        className="ios-elevated w-full max-w-md space-y-4 rounded-3xl p-5 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--label-primary)]">
            {t(prefs.language, 'payCardTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(prefs.language, 'close')}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--label-secondary)]"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs text-[var(--label-secondary)]">{t(prefs.language, 'payCardNote')}</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-medium text-[var(--label-secondary)]">
            {t(prefs.language, 'payCardFrom')}
            <IosSelect
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
              containerClassName="mt-1.5"
            >
              {sourceAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {isAr ? a.name : a.nameEn}
                </option>
              ))}
            </IosSelect>
          </label>

          <label className="block text-xs font-medium text-[var(--label-secondary)]">
            {t(prefs.language, 'payCardAmount')} ({cardAccount.currency})
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="mt-1.5 min-h-[48px] w-full rounded-2xl bg-[var(--bg-grouped)] px-4 text-lg font-bold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
            />
          </label>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] flex-1 rounded-2xl bg-[var(--bg-tertiary)] text-sm font-semibold text-[var(--label-primary)]"
            >
              {t(prefs.language, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={!fromId || !Number.isFinite(parsed) || parsed <= 0}
              className={`min-h-[48px] flex-1 rounded-2xl text-sm font-semibold text-white ${
                fromId && Number.isFinite(parsed) && parsed > 0
                  ? 'bg-[var(--tint-green)]'
                  : 'cursor-not-allowed bg-[var(--tint-green)]/40'
              }`}
            >
              {t(prefs.language, 'confirm')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------- Add / Edit Account Modal ---------- */
const TYPE_ICONS: Record<AccountType, { icon: string; color: string }> = {
  checking: { icon: 'Landmark', color: '#007AFF' },
  cash: { icon: 'Banknote', color: '#34C759' },
  savings: { icon: 'Shield', color: '#30B0C7' },
  digital_wallet: { icon: 'Smartphone', color: '#5856D6' },
  credit_card: { icon: 'CreditCard', color: '#FF9500' },
};

export const AccountEditorModal: React.FC<{
  open: boolean;
  editingAccount: Account | null;
  onClose: () => void;
}> = ({ open, editingAccount, onClose }) => {
  const { prefs, accounts, saveAccount, deleteAccount } = useFinance();
  const isAr = prefs.language === 'ar';

  const [name, setName] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [type, setType] = useState<AccountType>('checking');
  const [currency, setCurrency] = useState<CurrencyCode>('SAR');
  const [initialBalance, setInitialBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('10000');
  const [includeInNetWorth, setIncludeInNetWorth] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingAccount) {
      setName(editingAccount.name);
      setNameEn(editingAccount.nameEn);
      setType(editingAccount.type);
      setCurrency(editingAccount.currency);
      setInitialBalance(String(editingAccount.initialBalance));
      setCreditLimit(String(editingAccount.creditLimit ?? 10000));
      setIncludeInNetWorth(editingAccount.includeInNetWorth);
    } else {
      setName('');
      setNameEn('');
      setType('checking');
      setCurrency('SAR');
      setInitialBalance('0');
      setCreditLimit('10000');
      setIncludeInNetWorth(true);
    }
  }, [open, editingAccount]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() && !nameEn.trim()) {
      setError(t(prefs.language, 'errAccountNameRequired'));
      return;
    }
    const initVal = parseFloat(initialBalance);
    const limitVal = parseFloat(creditLimit);
    const meta = TYPE_ICONS[type];

    await saveAccount({
      id: editingAccount?.id || `acc_${Date.now()}`,
      name: name.trim() || nameEn.trim(),
      nameEn: nameEn.trim() || name.trim(),
      type,
      currency,
      initialBalance: Number.isFinite(initVal) ? initVal : 0,
      creditLimit: type === 'credit_card' && Number.isFinite(limitVal) ? limitVal : undefined,
      billingDay: type === 'credit_card' ? editingAccount?.billingDay ?? 20 : undefined,
      dueDay: type === 'credit_card' ? editingAccount?.dueDay ?? 5 : undefined,
      color: editingAccount?.color || meta.color,
      icon: meta.icon,
      order: editingAccount?.order ?? accounts.length + 1,
      includeInNetWorth,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t(prefs.language, editingAccount ? 'editAccount' : 'addAccount')}
      onClick={onClose}
    >
      <div
        className="ios-elevated w-full max-w-md space-y-4 rounded-3xl p-5 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--label-primary)]">
            {t(prefs.language, editingAccount ? 'editAccount' : 'addAccount')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(prefs.language, 'close')}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--label-secondary)]"
          >
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-[var(--tint-red)]/12 px-3 py-2 text-xs font-medium text-[var(--tint-red)]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'accountNameAr')}
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="محفظة D360"
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
              />
            </label>
            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'accountNameEn')}
              <input
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="D360 Wallet"
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'accountType')}
              <IosSelect
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                containerClassName="mt-1"
              >
                <option value="checking">{t(prefs.language, 'accChecking')}</option>
                <option value="cash">{t(prefs.language, 'accCash')}</option>
                <option value="digital_wallet">{t(prefs.language, 'accDigitalWallet')}</option>
                <option value="savings">{t(prefs.language, 'accSavings')}</option>
                <option value="credit_card">{t(prefs.language, 'accCreditCard')}</option>
              </IosSelect>
            </label>

            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'currency')}
              <IosSelect
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                containerClassName="mt-1"
              >
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code} — {isAr ? CURRENCY_META[code].nameAr : CURRENCY_META[code].nameEn}
                  </option>
                ))}
              </IosSelect>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'initialBalance')}
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
              />
            </label>

            {type === 'credit_card' && (
              <label className="block text-xs font-medium text-[var(--label-secondary)]">
                {t(prefs.language, 'creditLimit')}
                <input
                  type="number"
                  inputMode="decimal"
                  step="100"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
                />
              </label>
            )}
          </div>

          <label className="flex min-h-[44px] items-center justify-between rounded-xl bg-[var(--bg-grouped)] px-3.5 text-sm text-[var(--label-primary)]">
            <span>{t(prefs.language, 'includeInNetWorth')}</span>
            <input
              type="checkbox"
              checked={includeInNetWorth}
              onChange={(e) => setIncludeInNetWorth(e.target.checked)}
              className="h-5 w-5 accent-[var(--tint-blue)]"
            />
          </label>

          <div className="flex gap-2 pt-1">
            {editingAccount && accounts.length > 1 && (
              <button
                type="button"
                onClick={async () => {
                  await deleteAccount(editingAccount.id);
                  onClose();
                }}
                aria-label={t(prefs.language, 'delete')}
                className="flex min-h-[48px] w-12 items-center justify-center rounded-2xl bg-[var(--tint-red)]/12 text-[var(--tint-red)]"
              >
                <Trash2 size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] flex-1 rounded-2xl bg-[var(--bg-tertiary)] text-sm font-semibold text-[var(--label-primary)]"
            >
              {t(prefs.language, 'cancel')}
            </button>
            <button
              type="submit"
              className="min-h-[48px] flex-1 rounded-2xl bg-[var(--tint-blue)] text-sm font-semibold text-white"
            >
              {t(prefs.language, 'save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
