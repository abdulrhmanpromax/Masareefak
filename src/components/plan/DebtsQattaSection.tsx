import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  HandCoins,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { DebtRecord } from '../../types/finance';
import { useFinance } from '../../context/FinanceContext';
import { t } from '../../i18n/translations';
import {
  computeQattaSettlements,
  formatQattaWhatsAppSummary,
  type QattaExpense,
} from '../../utils/planning';
import { CurrencyAmount } from '../CurrencyAmount';
import { IosSelect } from '../IosSelect';

export const DebtsQattaSection: React.FC = () => {
  const { prefs, debts, saveDebt, deleteDebt, logDebtSettlement, showNotice } = useFinance();
  const isAr = prefs.language === 'ar';

  // Personal Debts state
  const [addDebtOpen, setAddDebtOpen] = useState(false);
  const [personName, setPersonName] = useState('');
  const [debtDirection, setDebtDirection] = useState<'owed_to_me' | 'owed_by_me'>('owed_to_me');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtNote, setDebtNote] = useState('');
  const [settleDebtId, setSettleDebtId] = useState<string | null>(null);
  const [settleAmount, setSettleAmount] = useState('');

  // Qatta Group Splitter state (pre-seeded with a realistic Saudi outing example so users see live minimal settlements immediately)
  const [qattaTitle, setQattaTitle] = useState(isAr ? 'طلعة الاستراحة' : 'Weekend Chalet');
  const [participants, setParticipants] = useState<string[]>(
    isAr ? ['أحمد', 'سعد', 'خالد'] : ['Ahmed', 'Saad', 'Khalid']
  );
  const [newParticipant, setNewParticipant] = useState('');
  const [qattaExpenses, setQattaExpenses] = useState<QattaExpense[]>(() => [
    {
      id: 'qexp_1',
      title: isAr ? 'حجز الاستراحة' : 'Chalet Booking',
      paidBy: isAr ? 'أحمد' : 'Ahmed',
      amount: 600,
      splitMode: 'equal',
    },
    {
      id: 'qexp_2',
      title: isAr ? 'العشاء والقهوة' : 'Dinner & Coffee',
      paidBy: isAr ? 'سعد' : 'Saad',
      amount: 300,
      splitMode: 'equal',
    },
  ]);

  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expPaidBy, setExpPaidBy] = useState(() => participants[0] ?? '');
  const [expSplitMode, setExpSplitMode] = useState<'equal' | 'custom'>('equal');
  const [customShares, setCustomShares] = useState<Record<string, string>>({});

  const debtTotals = useMemo(() => {
    let lent = 0;
    let borrowed = 0;
    for (const d of debts) {
      if (d.settled || d.remainingAmount <= 0) continue;
      if (d.direction === 'owed_to_me') lent += d.remainingAmount;
      else borrowed += d.remainingAmount;
    }
    return { lent, borrowed };
  }, [debts]);

  const qattaSummary = useMemo(
    () => computeQattaSettlements(participants, qattaExpenses),
    [participants, qattaExpenses]
  );

  const copyTextSafe = async (text: string, msgAr: string, msgEn: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Fallback gracefully in restricted contexts
    }
    showNotice(msgAr, msgEn);
  };

  const handleCreateDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(debtAmount);
    if (!personName.trim() || !Number.isFinite(num) || num <= 0) return;
    const record: DebtRecord = {
      id: `debt_${Date.now()}`,
      personName: personName.trim(),
      direction: debtDirection,
      totalAmount: num,
      remainingAmount: num,
      currency: 'SAR',
      note: debtNote.trim() || undefined,
      settled: false,
    };
    await saveDebt(record);
    setPersonName('');
    setDebtAmount('');
    setDebtNote('');
    setAddDebtOpen(false);
  };

  const handleConfirmSettle = async (debtId: string) => {
    const val = parseFloat(settleAmount);
    if (!Number.isFinite(val) || val <= 0) return;
    await logDebtSettlement(debtId, val);
    setSettleDebtId(null);
    setSettleAmount('');
  };

  const handleAddParticipant = () => {
    const trimmed = newParticipant.trim();
    if (!trimmed || participants.includes(trimmed)) return;
    setParticipants((prev) => [...prev, trimmed]);
    if (!expPaidBy) setExpPaidBy(trimmed);
    setNewParticipant('');
  };

  const handleRemoveParticipant = (name: string) => {
    if (participants.length <= 2) return;
    setParticipants((prev) => prev.filter((p) => p !== name));
    setQattaExpenses((prev) => prev.filter((ex) => ex.paidBy !== name));
    if (expPaidBy === name) {
      const next = participants.find((p) => p !== name) ?? '';
      setExpPaidBy(next);
    }
  };

  const handleAddQattaExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(expAmount);
    const payer = participants.includes(expPaidBy) ? expPaidBy : participants[0];
    if (!expTitle.trim() || !Number.isFinite(amt) || amt <= 0 || !payer) return;

    let parsedCustom: Record<string, number> | undefined;
    if (expSplitMode === 'custom') {
      parsedCustom = {};
      for (const p of participants) {
        parsedCustom[p] = parseFloat(customShares[p] || '0') || 0;
      }
    }

    setQattaExpenses((prev) => [
      ...prev,
      {
        id: `qexp_${Date.now()}`,
        title: expTitle.trim(),
        paidBy: payer,
        amount: amt,
        splitMode: expSplitMode,
        customShares: parsedCustom,
      },
    ]);
    setExpTitle('');
    setExpAmount('');
    setCustomShares({});
  };

  const handleConvertSettlementToDebt = async (from: string, to: string, amountSAR: number) => {
    const record: DebtRecord = {
      id: `debt_qatta_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      personName: from,
      direction: 'owed_to_me',
      totalAmount: amountSAR,
      remainingAmount: amountSAR,
      currency: 'SAR',
      note: isAr
        ? `حصة قطّة (${qattaTitle || 'قطّة'}) — مستحقة لـ ${to}`
        : `Qatta share (${qattaTitle || 'Qatta'}) — owed to ${to}`,
      settled: false,
    };
    await saveDebt(record);
    showNotice(t('ar', 'qattaConvertedToDebt'), t('en', 'qattaConvertedToDebt'));
  };

  return (
    <div className="space-y-5">
      {/* Personal Debts Section */}
      <section className="space-y-3" aria-label={t(prefs.language, 'debtsTitle')}>
        <div className="ios-card rounded-3xl p-5">
          <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid flex-1 grid-cols-2 gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--label-secondary)]">
                  {t(prefs.language, 'debtsOwedToMe')}
                </div>
                <CurrencyAmount
                  amount={debtTotals.lent}
                  currency="SAR"
                  lang={prefs.language}
                  numeralStyle={prefs.numeralStyle}
                  currencyDisplayMode={prefs.currencyDisplayMode}
                  privacyMasked={prefs.privacyMasked}
                  className="mt-1 text-xl font-bold text-[var(--tint-green)] sm:text-2xl"
                />
              </div>
              <div className="min-w-0 border-s border-[var(--separator)] ps-3">
                <div className="text-xs font-semibold text-[var(--label-secondary)]">
                  {t(prefs.language, 'debtsOwedByMe')}
                </div>
                <CurrencyAmount
                  amount={debtTotals.borrowed}
                  currency="SAR"
                  lang={prefs.language}
                  numeralStyle={prefs.numeralStyle}
                  currencyDisplayMode={prefs.currencyDisplayMode}
                  privacyMasked={prefs.privacyMasked}
                  className="mt-1 text-xl font-bold text-[var(--tint-red)] sm:text-2xl"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAddDebtOpen(true)}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[var(--tint-blue)] px-4 text-xs font-bold text-white whitespace-nowrap active:opacity-85 sm:w-auto"
            >
              <Plus size={16} aria-hidden="true" />
              <span>{t(prefs.language, 'debtsAdd')}</span>
            </button>
          </div>
        </div>

        {/* Debt Cards */}
        <div className="space-y-2.5">
          {debts.map((debt) => {
            const isOwedToMe = debt.direction === 'owed_to_me';
            const settling = settleDebtId === debt.id;

            const reminderMsg = isAr
              ? `السلام عليكم ${debt.personName}، تذكير ودي بالمبلغ المتبقي (${debt.remainingAmount.toFixed(2)} ر.س)${debt.note ? ` — ${debt.note}` : ''}. يعطيك العافية.`
              : `Hi ${debt.personName}, friendly reminder about the remaining balance of ${debt.remainingAmount.toFixed(2)} SAR${debt.note ? ` (${debt.note})` : ''}. Thanks!`;

            return (
              <div key={debt.id} className="ios-card space-y-3 rounded-3xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                      style={{
                        backgroundColor: isOwedToMe
                          ? 'color-mix(in srgb, var(--tint-green) 15%, transparent)'
                          : 'color-mix(in srgb, var(--tint-red) 15%, transparent)',
                        color: isOwedToMe ? 'var(--tint-green)' : 'var(--tint-red)',
                      }}
                    >
                      <HandCoins size={18} aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-bold leading-snug text-[var(--label-primary)]">
                        {debt.personName}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                            isOwedToMe
                              ? 'bg-[var(--tint-green)]/14 text-[var(--tint-green)]'
                              : 'bg-[var(--tint-red)]/14 text-[var(--tint-red)]'
                          }`}
                        >
                          {t(prefs.language, isOwedToMe ? 'debtsOwedToMe' : 'debtsOwedByMe')}
                        </span>
                      </div>
                      {debt.note && (
                        <div className="mt-1.5 text-xs leading-relaxed text-[var(--label-secondary)]">
                          {debt.note}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 text-end">
                    <CurrencyAmount
                      amount={debt.remainingAmount}
                      currency={debt.currency}
                      lang={prefs.language}
                      numeralStyle={prefs.numeralStyle}
                      currencyDisplayMode={prefs.currencyDisplayMode}
                      privacyMasked={prefs.privacyMasked}
                      className="text-[15px] font-bold text-[var(--label-primary)]"
                    />
                    <div className="mt-0.5 text-[11px] text-[var(--label-secondary)] whitespace-nowrap">
                      {t(prefs.language, 'budgetSpentOf')}{' '}
                      <CurrencyAmount
                        amount={debt.totalAmount}
                        currency={debt.currency}
                        lang={prefs.language}
                        numeralStyle={prefs.numeralStyle}
                        currencyDisplayMode={prefs.currencyDisplayMode}
                        privacyMasked={prefs.privacyMasked}
                        decimals={0}
                      />
                    </div>
                  </div>
                </div>

                {settling && (
                  <div className="flex items-center gap-2 rounded-2xl bg-[var(--bg-grouped)] p-2.5">
                    <input
                      type="number"
                      inputMode="decimal"
                      min="1"
                      max={debt.remainingAmount}
                      step="0.01"
                      value={settleAmount}
                      onChange={(e) => setSettleAmount(e.target.value)}
                      aria-label={t(prefs.language, 'debtsSettle')}
                      className="min-h-[42px] flex-1 rounded-xl bg-[var(--bg-card)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleConfirmSettle(debt.id)}
                      className="min-h-[42px] rounded-xl bg-[var(--tint-green)] px-4 text-xs font-bold text-white"
                    >
                      {t(prefs.language, 'confirm')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettleDebtId(null)}
                      aria-label={t(prefs.language, 'cancel')}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-tertiary)] text-[var(--label-primary)]"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-0.5">
                  {!debt.settled && debt.remainingAmount > 0 ? (
                    <div className={`grid flex-1 gap-2 ${isOwedToMe ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      <button
                        type="button"
                        onClick={() => {
                          setSettleDebtId(debt.id);
                          setSettleAmount(String(debt.remainingAmount));
                        }}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[var(--tint-blue)]/14 px-2.5 text-xs font-bold text-[var(--tint-blue)] whitespace-nowrap active:bg-[var(--tint-blue)]/24"
                      >
                        <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
                        <span>{t(prefs.language, 'debtsSettle')}</span>
                      </button>

                      {isOwedToMe && (
                        <button
                          type="button"
                          onClick={() =>
                            void copyTextSafe(
                              reminderMsg,
                              t('ar', 'debtsReminderCopied'),
                              t('en', 'debtsReminderCopied')
                            )
                          }
                          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[var(--tint-green)]/14 px-2.5 text-xs font-bold text-[var(--tint-green)] whitespace-nowrap active:bg-[var(--tint-green)]/24"
                        >
                          <Copy size={14} className="shrink-0" aria-hidden="true" />
                          <span>{t(prefs.language, 'debtsCopyReminder')}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex min-h-[44px] flex-1 items-center gap-1.5 text-xs font-bold text-[var(--tint-green)]">
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>{t(prefs.language, 'debtsSettled')}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void deleteDebt(debt.id)}
                    aria-label={`${t(prefs.language, 'delete')} ${debt.personName}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-grouped)] text-[var(--tint-red)]"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Qatta Group Splitter (حاسبة القطّة) */}
      <section
        aria-label={t(prefs.language, 'qattaTitle')}
        className="ios-card space-y-4 rounded-3xl p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--tint-blue)]/14 text-[var(--tint-blue)]">
              <Users size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold leading-snug text-[var(--label-primary)]">
                {t(prefs.language, 'qattaTitle')}
              </h3>
              <div className="mt-0.5 text-xs text-[var(--label-secondary)]">
                <CurrencyAmount
                  amount={qattaSummary.totalSAR}
                  currency="SAR"
                  lang={prefs.language}
                  numeralStyle={prefs.numeralStyle}
                  currencyDisplayMode={prefs.currencyDisplayMode}
                  privacyMasked={prefs.privacyMasked}
                  className="font-bold text-[var(--label-primary)]"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              void copyTextSafe(
                formatQattaWhatsAppSummary(qattaTitle, qattaSummary, prefs.language),
                t('ar', 'qattaCopiedWhatsApp'),
                t('en', 'qattaCopiedWhatsApp')
              )
            }
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[var(--tint-green)] px-4 text-xs font-bold text-white whitespace-nowrap active:opacity-85 sm:w-auto"
          >
            <Copy size={14} aria-hidden="true" />
            <span>{t(prefs.language, 'qattaCopyWhatsApp')}</span>
          </button>
        </div>

        {/* Outing Title & Participants */}
        <div className="space-y-2.5">
          <input
            type="text"
            value={qattaTitle}
            onChange={(e) => setQattaTitle(e.target.value)}
            aria-label={t(prefs.language, 'qattaTitle')}
            className="min-h-[42px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
          />

          <div className="flex flex-wrap items-center gap-2">
            {participants.map((p) => (
              <span
                key={p}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--bg-grouped)] px-3 text-xs font-semibold text-[var(--label-primary)]"
              >
                <span>{p}</span>
                {participants.length > 2 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveParticipant(p)}
                    aria-label={`${t(prefs.language, 'delete')} ${p}`}
                    className="text-[var(--label-secondary)] hover:text-[var(--tint-red)]"
                  >
                    <X size={13} />
                  </button>
                )}
              </span>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newParticipant}
              onChange={(e) => setNewParticipant(e.target.value)}
              placeholder={t(prefs.language, 'qattaAddPerson')}
              aria-label={t(prefs.language, 'qattaAddPerson')}
              className="min-h-[42px] flex-1 rounded-xl bg-[var(--bg-grouped)] px-3 text-xs text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
            />
            <button
              type="button"
              onClick={handleAddParticipant}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--tint-blue)]/14 px-3.5 text-xs font-bold text-[var(--tint-blue)] whitespace-nowrap"
            >
              <UserPlus size={15} aria-hidden="true" />
              <span>{t(prefs.language, 'qattaAddPerson')}</span>
            </button>
          </div>
        </div>

        {/* Add Shared Expense Form */}
        <form onSubmit={handleAddQattaExpense} className="space-y-2.5 rounded-2xl bg-[var(--bg-grouped)] p-3.5">
          <div className="text-xs font-bold text-[var(--label-primary)]">
            {t(prefs.language, 'qattaAddExpense')}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder={isAr ? 'الوصف (مثال: مقاضي)' : 'Item (e.g., Groceries)'}
              className="min-h-[42px] rounded-xl bg-[var(--bg-card)] px-3 text-xs text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
            />
            <input
              type="number"
              inputMode="decimal"
              min="1"
              step="0.01"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder={`${t(prefs.language, 'amount')} (SAR)`}
              className="min-h-[42px] rounded-xl bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
            />
            <IosSelect
              value={participants.includes(expPaidBy) ? expPaidBy : participants[0] ?? ''}
              onChange={(e) => setExpPaidBy(e.target.value)}
              aria-label={t(prefs.language, 'qattaPaidBy')}
              className="bg-[var(--bg-card)]"
            >
              {participants.map((p) => (
                <option key={p} value={p}>
                  {t(prefs.language, 'qattaPaidBy')}: {p}
                </option>
              ))}
            </IosSelect>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {(['equal', 'custom'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setExpSplitMode(m)}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold ${
                    expSplitMode === m
                      ? 'bg-[var(--tint-blue)] text-white'
                      : 'bg-[var(--bg-card)] text-[var(--label-secondary)]'
                  }`}
                >
                  {t(prefs.language, m === 'equal' ? 'qattaSplitEqual' : 'qattaSplitCustom')}
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="min-h-[40px] rounded-xl bg-[var(--tint-blue)] px-4 text-xs font-bold text-white"
            >
              {t(prefs.language, 'qattaAddExpense')}
            </button>
          </div>

          {expSplitMode === 'custom' && (
            <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
              {participants.map((p) => (
                <label key={p} className="block text-[11px] font-semibold text-[var(--label-secondary)]">
                  {p}
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={customShares[p] ?? ''}
                    onChange={(e) =>
                      setCustomShares((prev) => ({ ...prev, [p]: e.target.value }))
                    }
                    placeholder="0"
                    className="mt-1 min-h-[38px] w-full rounded-xl bg-[var(--bg-card)] px-2.5 text-xs font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
                  />
                </label>
              ))}
            </div>
          )}
        </form>

        {/* Shared Expenses List */}
        {qattaExpenses.length > 0 && (
          <div className="divide-y divide-[var(--separator)] rounded-2xl bg-[var(--bg-grouped)] px-3.5">
            {qattaExpenses.map((ex) => (
              <div key={ex.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="font-bold leading-snug text-[var(--label-primary)]">{ex.title}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--label-secondary)]">
                    {t(prefs.language, 'qattaPaidBy')}: {ex.paidBy} ·{' '}
                    {t(prefs.language, ex.splitMode === 'equal' ? 'qattaSplitEqual' : 'qattaSplitCustom')}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <CurrencyAmount
                    amount={ex.amount}
                    currency="SAR"
                    lang={prefs.language}
                    numeralStyle={prefs.numeralStyle}
                    currencyDisplayMode={prefs.currencyDisplayMode}
                    privacyMasked={prefs.privacyMasked}
                    className="font-bold text-[var(--label-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setQattaExpenses((prev) => prev.filter((item) => item.id !== ex.id))
                    }
                    aria-label={`${t(prefs.language, 'delete')} ${ex.title}`}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--tint-red)]"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Minimal Settlements Result */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[var(--label-primary)]">
            {t(prefs.language, 'qattaSettlementsTitle')}
          </div>

          {qattaSummary.settlements.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-grouped)] px-4 py-3 text-xs text-[var(--label-secondary)]">
              {isAr ? 'الحسابات متساوية ولا توجد تحويلات مطلوبة.' : 'All shares are balanced.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {qattaSummary.settlements.map((st, idx) => (
                <div
                  key={`${st.from}_${st.to}_${idx}`}
                  className="space-y-2.5 rounded-2xl bg-[var(--bg-grouped)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] font-bold text-[var(--label-primary)]">
                      <span>{st.from}</span>
                      <ArrowRight
                        size={14}
                        className="shrink-0 text-[var(--tint-blue)] rtl:-scale-x-100"
                        aria-hidden="true"
                      />
                      <span>{st.to}</span>
                    </div>

                    <CurrencyAmount
                      amount={st.amountSAR}
                      currency="SAR"
                      lang={prefs.language}
                      numeralStyle={prefs.numeralStyle}
                      currencyDisplayMode={prefs.currencyDisplayMode}
                      privacyMasked={prefs.privacyMasked}
                      className="shrink-0 text-sm font-bold text-[var(--tint-blue)]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void handleConvertSettlementToDebt(st.from, st.to, st.amountSAR)
                    }
                    className="min-h-[40px] w-full rounded-xl bg-[var(--tint-blue)]/14 px-3 text-xs font-bold text-[var(--tint-blue)] active:bg-[var(--tint-blue)]/24"
                  >
                    {t(prefs.language, 'qattaConvertToDebt')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Add Debt Modal */}
      {addDebtOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t(prefs.language, 'debtsAdd')}
          onClick={() => setAddDebtOpen(false)}
        >
          <form
            onSubmit={handleCreateDebt}
            onClick={(e) => e.stopPropagation()}
            className="ios-elevated pb-safe w-full max-w-md space-y-4 rounded-t-3xl p-5 sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--label-primary)]">
                {t(prefs.language, 'debtsAdd')}
              </h3>
              <button
                type="button"
                onClick={() => setAddDebtOpen(false)}
                aria-label={t(prefs.language, 'close')}
                className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--label-secondary)]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['owed_to_me', 'owed_by_me'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDebtDirection(dir)}
                  className={`min-h-[44px] rounded-xl text-xs font-bold ${
                    debtDirection === dir
                      ? dir === 'owed_to_me'
                        ? 'bg-[var(--tint-green)] text-white'
                        : 'bg-[var(--tint-red)] text-white'
                      : 'bg-[var(--bg-grouped)] text-[var(--label-primary)]'
                  }`}
                >
                  {t(prefs.language, dir === 'owed_to_me' ? 'debtsOwedToMe' : 'debtsOwedByMe')}
                </button>
              ))}
            </div>

            <label className="block text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'debtsPersonName')}
              <input
                type="text"
                required
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                placeholder={isAr ? 'مثال: فيصل العتيبي' : 'e.g., Faisal Al-Otaibi'}
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
              />
            </label>

            <label className="block text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'amount')} (SAR)
              <input
                type="number"
                inputMode="decimal"
                required
                min="1"
                step="0.01"
                value={debtAmount}
                onChange={(e) => setDebtAmount(e.target.value)}
                placeholder="500"
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
              />
            </label>

            <label className="block text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'note')}
              <input
                type="text"
                value={debtNote}
                onChange={(e) => setDebtNote(e.target.value)}
                placeholder={t(prefs.language, 'notePlaceholder')}
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
              />
            </label>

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
