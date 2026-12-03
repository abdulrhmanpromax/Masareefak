import React, { useState } from 'react';
import {
  CalendarClock,
  CreditCard,
  HandCoins,
  PiggyBank,
  SlidersHorizontal,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import { BillsSection } from '../components/plan/BillsSection';
import { BnplSection } from '../components/plan/BnplSection';
import { BudgetsSection } from '../components/plan/BudgetsSection';
import { DebtsQattaSection } from '../components/plan/DebtsQattaSection';
import { GoalsSection } from '../components/plan/GoalsSection';

export type PlanSubTab = 'budgets' | 'bnpl' | 'bills' | 'debts' | 'goals';

interface PlanViewProps {
  initialSection?: PlanSubTab;
}

export const PlanView: React.FC<PlanViewProps> = ({ initialSection = 'budgets' }) => {
  const { prefs } = useFinance();
  const [section, setSection] = useState<PlanSubTab>(initialSection);

  const tabs: Array<{
    id: PlanSubTab;
    labelKey: 'planBudgets' | 'planBnpl' | 'planBills' | 'planDebtsQatta' | 'planGoals';
    icon: React.ComponentType<{ size?: number; className?: string }>;
  }> = [
    { id: 'budgets', labelKey: 'planBudgets', icon: SlidersHorizontal },
    { id: 'bnpl', labelKey: 'planBnpl', icon: CreditCard },
    { id: 'bills', labelKey: 'planBills', icon: CalendarClock },
    { id: 'debts', labelKey: 'planDebtsQatta', icon: HandCoins },
    { id: 'goals', labelKey: 'planGoals', icon: PiggyBank },
  ];

  return (
    <div className="space-y-4">
      {/* Smooth Horizontally Scrollable Pill Strip with Subtle Trailing Fade Mask */}
      <div className="relative -mx-4">
        <div
          role="tablist"
          aria-label={t(prefs.language, 'tabPlan')}
          className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 pe-8 py-0.5"
        >
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={(e) => {
                  setSection(item.id);
                  e.currentTarget.scrollIntoView({
                    inline: 'center',
                    block: 'nearest',
                    behavior: 'smooth',
                  });
                }}
                className={`flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--tint-blue)] text-white shadow-xs'
                    : 'ios-card text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
                }`}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{t(prefs.language, item.labelKey)}</span>
              </button>
            );
          })}
        </div>
        <div className="scroll-fade-end" aria-hidden="true" />
      </div>

      {section === 'budgets' && <BudgetsSection />}
      {section === 'bnpl' && <BnplSection />}
      {section === 'bills' && <BillsSection />}
      {section === 'debts' && <DebtsQattaSection />}
      {section === 'goals' && <GoalsSection />}
    </div>
  );
};
