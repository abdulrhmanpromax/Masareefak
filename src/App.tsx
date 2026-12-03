import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarRange,
  Eye,
  EyeOff,
  Home,
  Plus,
  RotateCcw,
  Settings,
  Share,
  WifiOff,
  X,
} from 'lucide-react';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { t } from './i18n/translations';
import type { ActiveTab, Transaction } from './types/finance';
import {
  isBackupReminderDue,
  parseQuickAddUrlParams,
  type QuickAddPrefill,
} from './utils/dataOwnership';
import { formatDualDateHeader } from './utils/hijri';
import {
  loadPinLockConfig,
  savePinLockConfig,
  type PinLockConfig,
} from './utils/pinSecurity';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PinLockScreen } from './components/PinLockScreen';
import { PrintableStatement } from './components/PrintableStatement';
import { QuickAddSheet } from './components/QuickAddSheet';
import { SettingsModal } from './components/SettingsModal';
import { TransactionActionSheet } from './components/TransactionActionSheet';
import { InsightsView } from './views/InsightsView';
import { LedgerView } from './views/LedgerView';
import { PlanView } from './views/PlanView';
import { TodayView } from './views/TodayView';

const IOS_TIP_DISMISSED_KEY = 'masareefak_ios_tip_dismissed';

const AppShell: React.FC = () => {
  const {
    loading,
    prefs,
    settings,
    toggleLanguage,
    togglePrivacyMasked,
    toast,
    dismissToast,
    triggerUndo,
    showNotice,
  } = useFinance();

  const isOnline = useOnlineStatus();
  const { isIOS, isInstalled } = usePWAInstall();

  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddPrefill, setQuickAddPrefill] = useState<QuickAddPrefill | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Local PIN Lock state
  const [pinConfig, setPinConfig] = useState<PinLockConfig | null>(() => loadPinLockConfig());
  const [isLocked, setIsLocked] = useState<boolean>(() => Boolean(loadPinLockConfig()?.enabled));
  const hiddenAtRef = useRef<number | null>(null);

  // Dismissible iOS Safari Home Screen tip
  const [iosTipDismissed, setIosTipDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(IOS_TIP_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Startup iOS Shortcuts & Apple Pay URL Intake (?quickAdd=1&sms=...&amount=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefill = parseQuickAddUrlParams(window.location.search);
    if (prefill) {
      setEditingTransaction(null);
      setQuickAddPrefill(prefill);
      setQuickAddOpen(true);
      try {
        window.history.replaceState({}, '', window.location.pathname + window.location.hash);
      } catch {
        // ignore history API errors in restricted contexts
      }
    }
  }, []);

  // Auto-lock on background / tab switch according to autoLockMinutes
  useEffect(() => {
    if (!pinConfig?.enabled) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible') {
        const hiddenAt = hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (hiddenAt !== null) {
          const elapsedMs = Date.now() - hiddenAt;
          if (pinConfig.autoLockMinutes === 0 || elapsedMs >= pinConfig.autoLockMinutes * 60_000) {
            setIsLocked(true);
          }
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [pinConfig]);

  const dualDate = useMemo(
    () => formatDualDateHeader(new Date(), prefs.language, prefs.numeralStyle),
    [prefs.language, prefs.numeralStyle]
  );

  const backupDue = useMemo(
    () => isBackupReminderDue(settings.lastBackupAt),
    [settings.lastBackupAt]
  );

  const isAr = prefs.language === 'ar';

  const navItems: Array<{
    id: ActiveTab;
    labelKey: 'tabToday' | 'tabLedger' | 'tabPlan' | 'tabInsights';
    icon: React.ComponentType<{ size?: number; className?: string }>;
  }> = [
    { id: 'today', labelKey: 'tabToday', icon: Home },
    { id: 'ledger', labelKey: 'tabLedger', icon: BookOpen },
    { id: 'plan', labelKey: 'tabPlan', icon: CalendarRange },
    { id: 'insights', labelKey: 'tabInsights', icon: BarChart3 },
  ];

  const handleOpenNewTransaction = () => {
    setEditingTransaction(null);
    setQuickAddPrefill(null);
    setQuickAddOpen(true);
  };

  const handleEditTransaction = (tx: Transaction) => {
    setQuickAddPrefill(null);
    setEditingTransaction(tx);
    setQuickAddOpen(true);
  };

  const handleDismissIosTip = () => {
    setIosTipDismissed(true);
    try {
      localStorage.setItem(IOS_TIP_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleRecoveryReset = () => {
    savePinLockConfig(null);
    setPinConfig(null);
    setIsLocked(false);
    showNotice(t('ar', 'pinUnlockedByRecovery'), t('en', 'pinUnlockedByRecovery'));
  };

  const showIosSafariTip = isIOS && !isInstalled && !iosTipDismissed;

  return (
    <>
      <div className="app-root-shell no-print">
        {/* Sticky Top Header (Liquid Glass — Balanced Optical Padding & Cohesive Action Group) */}
        <header className="ios-sticky-header pt-safe z-30 shrink-0">
          <div className="mx-auto max-w-5xl space-y-0.5 px-5 pt-4 pb-3">
            {/* Row 1: App Name + Cohesive Soft-Grouped Action Icons */}
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-[22px] font-bold leading-tight text-[var(--label-primary)]">
                {t(prefs.language, 'appName')}
              </h1>

              <div className="flex shrink-0 items-center gap-2 rounded-full bg-[var(--bg-tertiary)]/50 p-1">
                <button
                  type="button"
                  onClick={togglePrivacyMasked}
                  aria-label={t(prefs.language, prefs.privacyMasked ? 'privacyShow' : 'privacyHide')}
                  aria-pressed={prefs.privacyMasked}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-card)]/90 text-[var(--label-primary)] shadow-2xs transition-all hover:bg-[var(--bg-card)] active:scale-95"
                >
                  {prefs.privacyMasked ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>

                <button
                  type="button"
                  onClick={toggleLanguage}
                  aria-label={isAr ? 'Switch to English' : 'التبديل إلى العربية'}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-card)]/90 text-xs font-bold text-[var(--label-primary)] shadow-2xs transition-all hover:bg-[var(--bg-card)] active:scale-95"
                >
                  {t(prefs.language, 'switchLang')}
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label={t(prefs.language, 'settings')}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-card)]/90 text-[var(--label-primary)] shadow-2xs transition-all hover:bg-[var(--bg-card)] active:scale-95"
                >
                  <Settings size={17} />
                  {backupDue && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1 end-1 h-2 w-2 rounded-full bg-[var(--tint-orange)] ring-2 ring-[var(--bg-card)]"
                    />
                  )}
                </button>
              </div>
            </div>

            {/* Row 2: Full-width Untruncated Hijri + Gregorian Date Subtitle */}
            <p className="text-xs font-medium leading-snug text-[var(--label-secondary)]">
              {dualDate.hijri} · {dualDate.gregorian}
            </p>
          </div>
        </header>

        {/* Main Scrollable Viewport */}
        <main className="flex-1 overflow-y-auto overscroll-contain">
          <div className="mx-auto max-w-5xl px-4 pt-3.5 pb-36">
            {!isOnline && (
              <div className="mb-3 flex items-center gap-2 rounded-2xl bg-[var(--tint-orange)]/15 px-3.5 py-2 text-xs font-semibold text-[var(--tint-orange)]">
                <WifiOff size={15} aria-hidden="true" />
                <span>{t(prefs.language, 'offlineNotice')}</span>
              </div>
            )}

            {loading ? (
              <div className="space-y-4">
                <div className="ios-card h-44 animate-pulse rounded-3xl" />
                <div className="ios-card h-36 animate-pulse rounded-3xl" />
                <div className="ios-card h-56 animate-pulse rounded-3xl" />
              </div>
            ) : (
              <>
                {activeTab === 'today' && (
                  <TodayView
                    onSelectTransaction={setSelectedTransaction}
                    onOpenQuickAdd={handleOpenNewTransaction}
                  />
                )}
                {activeTab === 'ledger' && (
                  <LedgerView onSelectTransaction={setSelectedTransaction} />
                )}
                {activeTab === 'plan' && <PlanView />}
                {activeTab === 'insights' && <InsightsView />}
              </>
            )}
          </div>
        </main>

        {/* Non-standalone iOS Safari Install Tip Card */}
        {showIosSafariTip && !toast && (
          <div className="pointer-events-none fixed inset-x-0 bottom-24 z-30 flex justify-center px-4">
            <div className="ios-elevated pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl p-3.5 shadow-lg ring-1 ring-[var(--separator)]">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--tint-blue)]/14 text-[var(--tint-blue)]">
                <Share size={17} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[var(--label-primary)]">
                  {t(prefs.language, 'iosSafariTipTitle')}
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--label-secondary)]">
                  {t(prefs.language, 'iosSafariTipBody')}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDismissIosTip}
                aria-label={t(prefs.language, 'close')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--label-secondary)] hover:bg-[var(--bg-tertiary)]/50"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        {/* Universal 5-Second Floating Undo Toast */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4"
          >
            <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl bg-[var(--label-primary)] px-4 py-2.5 text-sm text-[var(--bg-card)] shadow-lg">
              <span className="font-medium">
                {isAr ? toast.messageAr : toast.messageEn}
              </span>
              {toast.id.startsWith('undo_') && (
                <button
                  type="button"
                  onClick={() => void triggerUndo()}
                  className="flex min-h-[36px] items-center gap-1 rounded-xl bg-[var(--tint-blue)] px-3 text-xs font-bold text-white whitespace-nowrap"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>{t(prefs.language, 'undo')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={dismissToast}
                aria-label={t(prefs.language, 'close')}
                className="flex h-8 w-8 items-center justify-center rounded-full opacity-75 hover:opacity-100"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        {/* Floating Bottom Liquid Glass Dock: Capsule 4-Tab Bar + Floating '+' Button */}
        <div className="pb-safe pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-3">
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <nav
              aria-label={isAr ? 'التنقل الرئيسي' : 'Main Navigation'}
              className="ios-liquid-glass pointer-events-auto grid flex-1 grid-cols-4 items-center rounded-full p-1"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-full px-1.5 py-1 transition-colors ${
                      active
                        ? 'bg-[var(--tint-blue)]/14 text-[var(--tint-blue)]'
                        : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
                    }`}
                  >
                    <Icon size={19} aria-hidden="true" />
                    <span className="text-[11px] font-semibold leading-tight whitespace-nowrap">
                      {t(prefs.language, item.labelKey)}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Floating Liquid Glass '+' Button */}
            <button
              type="button"
              onClick={handleOpenNewTransaction}
              aria-label={t(prefs.language, 'addTransaction')}
              className="ios-liquid-glass pointer-events-auto flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full text-white shadow-lg transition-transform active:scale-95"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--tint-blue) 88%, transparent)',
                borderColor: 'rgba(255, 255, 255, 0.28)',
              }}
            >
              <Plus size={25} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Global Modals & Sheets */}
        <QuickAddSheet
          open={quickAddOpen}
          editingTransaction={editingTransaction}
          initialPrefill={quickAddPrefill}
          onClose={() => {
            setQuickAddOpen(false);
            setEditingTransaction(null);
            setQuickAddPrefill(null);
          }}
        />

        <TransactionActionSheet
          transaction={selectedTransaction}
          onClose={() => setSelectedTransaction(null)}
          onEdit={handleEditTransaction}
        />

        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          pinConfig={pinConfig}
          onPinConfigChange={setPinConfig}
          onLockNow={() => setIsLocked(true)}
        />
      </div>

      {/* Print-Only Monthly Financial Statement (Zero Navigation Chrome) */}
      <PrintableStatement />

      {/* Authentic Apple iOS Local PIN Lock Overlay */}
      {pinConfig?.enabled && isLocked && (
        <PinLockScreen
          config={pinConfig}
          onUnlock={() => setIsLocked(false)}
          onRecoveryReset={handleRecoveryReset}
        />
      )}
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <FinanceProvider>
        <AppShell />
      </FinanceProvider>
    </ErrorBoundary>
  );
}
