import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { ImportanceLevel, QuickTemplate } from '../types/finance';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { IosSelect } from './IosSelect';

interface QuickTemplateModalProps {
  open: boolean;
  editingTemplate: QuickTemplate | null;
  onClose: () => void;
}

export const QuickTemplateModal: React.FC<QuickTemplateModalProps> = ({
  open,
  editingTemplate,
  onClose,
}) => {
  const { prefs, categories, accounts, saveQuickTemplate, deleteQuickTemplate } = useFinance();
  const isAr = prefs.language === 'ar';
  const expenseCategories = categories.filter((c) => c.type === 'expense');

  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [categoryId, setCategoryId] = useState('cat_coffee');
  const [accountId, setAccountId] = useState('');
  const [importance, setImportance] = useState<ImportanceLevel>('normal');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingTemplate) {
      setTitleAr(editingTemplate.titleAr);
      setTitleEn(editingTemplate.titleEn);
      setAmount(String(editingTemplate.amount));
      setMerchant(editingTemplate.merchant || '');
      setCategoryId(editingTemplate.categoryId);
      setAccountId(editingTemplate.accountId);
      setImportance(editingTemplate.importance);
    } else {
      setTitleAr('');
      setTitleEn('');
      setAmount('');
      setMerchant('');
      setCategoryId(expenseCategories[0]?.id || 'cat_coffee');
      setAccountId(accounts[0]?.id || '');
      setImportance('normal');
    }
    setError('');
  }, [open, editingTemplate, accounts]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmt = parseFloat(amount);
    if (!titleAr.trim() && !titleEn.trim()) {
      setError(t(prefs.language, 'errAccountNameRequired'));
      return;
    }
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setError(t(prefs.language, 'errInvalidAmount'));
      return;
    }
    const cat = expenseCategories.find((c) => c.id === categoryId) ?? expenseCategories[0];
    const finalAr = titleAr.trim() || titleEn.trim();
    const finalEn = titleEn.trim() || titleAr.trim();

    await saveQuickTemplate({
      id: editingTemplate?.id || `tpl_${Date.now()}`,
      titleAr: finalAr,
      titleEn: finalEn,
      amount: Math.round(parsedAmt * 100) / 100,
      categoryId: cat?.id || 'cat_other',
      accountId: accountId || accounts[0]?.id || '',
      merchant: merchant.trim() || undefined,
      importance,
      icon: cat?.icon || 'Tag',
      color: cat?.color || '#007AFF',
    });
    onClose();
  };

  const handleDelete = async () => {
    if (!editingTemplate) return;
    await deleteQuickTemplate(editingTemplate.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t(prefs.language, editingTemplate ? 'editTemplate' : 'addTemplate')}
      onClick={onClose}
    >
      <div
        className="ios-elevated w-full max-w-md overflow-hidden rounded-3xl pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ios-hairline-b flex items-center justify-between px-5 py-4">
          <h2 className="text-base font-bold text-[var(--label-primary)]">
            {t(prefs.language, editingTemplate ? 'editTemplate' : 'addTemplate')}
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

        <form onSubmit={handleSubmit} className="space-y-3.5 p-5">
          {error && (
            <div className="rounded-xl bg-[var(--tint-red)]/12 px-3 py-2 text-xs font-medium text-[var(--tint-red)]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'templateTitleAr')}
              <input
                type="text"
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                placeholder="قهوة"
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
              />
            </label>
            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'templateTitleEn')}
              <input
                type="text"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="Coffee"
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'templateAmount')}
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="18"
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
              />
            </label>
            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'merchant')}
              <input
                type="text"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder={t(prefs.language, 'merchantPlaceholder')}
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'category')}
              <IosSelect
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                containerClassName="mt-1"
              >
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isAr ? c.nameAr : c.nameEn}
                  </option>
                ))}
              </IosSelect>
            </label>

            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'account')}
              <IosSelect
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                containerClassName="mt-1"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {isAr ? a.name : a.nameEn}
                  </option>
                ))}
              </IosSelect>
            </label>
          </div>

          <div className="flex gap-2 pt-2">
            {editingTemplate && (
              <button
                type="button"
                onClick={handleDelete}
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
