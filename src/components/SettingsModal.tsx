import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  FileDown,
  FileSpreadsheet,
  HardDrive,
  KeyRound,
  Lock,
  Printer,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  exportFullDatabaseSnapshot,
  getReceiptsStorageStats,
  triggerJsonDownload,
} from '../db/indexedDb';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { t } from '../i18n/translations';
import type {
  CurrencyDisplayMode,
  Language,
  NumeralStyle,
  ThemeMode,
} from '../types/finance';
import {
  buildTransactionsCsv,
  estimateBackupBytes,
  isBackupReminderDue,
  triggerCsvDownload,
  validateBackupSnapshot,
} from '../utils/dataOwnership';
import { exportFinancialReportPdf } from '../utils/pdfExport';
import {
  createPinLockConfig,
  savePinLockConfig,
  type AutoLockMinutes,
  type PinLength,
  type PinLockConfig,
} from '../utils/pinSecurity';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  pinConfig: PinLockConfig | null;
  onPinConfigChange: (config: PinLockConfig | null) => void;
  onLockNow: () => void;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  pinConfig,
  onPinConfigChange,
  onLockNow,
}) => {
  const {
    prefs,
    setTheme,
    setLanguage,
    setNumeralStyle,
    setCurrencyDisplayMode,
    settings,
    updateSettings,
    accounts,
    accountBalances,
    wealth,
    cycleMetrics,
    safeToSpend,
    transactions,
    categories,
    quickTemplates,
    bnplPlans,
    debts,
    recurringBills,
    savingsGoals,
    resetToSampleData,
    clearSampleAndStartFresh,
    restoreBackupSnapshot,
    showNotice,
  } = useFinance();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Stage 3: Backup & Restore state
  const [includeReceipts, setIncludeReceipts] = useState(false);
  const [receiptStats, setReceiptStats] = useState<{ count: number; totalBytes: number }>({
    count: 0,
    totalBytes: 0,
  });
  const [restoreError, setRestoreError] = useState('');
  const [restoring, setRestoring] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Stage 3: Storage persistence & quota
  const [storageInfo, setStorageInfo] = useState<{
    persisted: boolean | null;
    usage: number | null;
    quota: number | null;
  }>({ persisted: null, usage: null, quota: null });

  // Stage 3: Local PIN Lock form state
  const [pinLength, setPinLength] = useState<PinLength>(4);
  const [autoLockMinutes, setAutoLockMinutes] = useState<AutoLockMinutes>(1);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [justCreatedRecoveryCode, setJustCreatedRecoveryCode] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setRestoreError('');
    setPinError('');

    let cancelled = false;
    void getReceiptsStorageStats()
      .then((stats) => {
        if (!cancelled) setReceiptStats(stats);
      })
      .catch(() => undefined);

    if (typeof navigator !== 'undefined' && navigator.storage) {
      Promise.all([
        navigator.storage.persisted ? navigator.storage.persisted().catch(() => null) : Promise.resolve(null),
        navigator.storage.estimate ? navigator.storage.estimate().catch(() => null) : Promise.resolve(null),
      ])
        .then(([persisted, est]) => {
          if (cancelled) return;
          setStorageInfo({
            persisted,
            usage: typeof est?.usage === 'number' ? est.usage : null,
            quota: typeof est?.quota === 'number' ? est.quota : null,
          });
        })
        .catch(() => undefined);
    }

    return () => {
      cancelled = true;
    };
  }, [open]);

  const baseJsonBytes = useMemo(() => {
    try {
      return new Blob([
        JSON.stringify({
          accounts,
          transactions,
          categories,
          quickTemplates,
          bnplPlans,
          debts,
          recurringBills,
          savingsGoals,
          settings,
        }),
      ]).size;
    } catch {
      return 8192;
    }
  }, [
    accounts,
    transactions,
    categories,
    quickTemplates,
    bnplPlans,
    debts,
    recurringBills,
    savingsGoals,
    settings,
  ]);

  const estimatedBackupSize = useMemo(
    () =>
      estimateBackupBytes({
        baseJsonBytes,
        receiptBlobsBytes: receiptStats.totalBytes,
        includeReceipts,
      }),
    [baseJsonBytes, receiptStats.totalBytes, includeReceipts]
  );

  const backupDue = useMemo(
    () => isBackupReminderDue(settings.lastBackupAt),
    [settings.lastBackupAt]
  );

  const shortcutUrlTemplate = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://masareefak.app';
    return `${origin}/?quickAdd=1&sms=[Shortcut Input]`;
  }, []);

  if (!open) return null;

  const isAr = prefs.language === 'ar';

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportFinancialReportPdf({
        lang: prefs.language,
        numeralStyle: prefs.numeralStyle,
        accounts,
        balances: accountBalances,
        wealth,
        cycleMetrics,
        safeToSpend,
        transactions,
        categories,
      });
      showNotice(t('ar', 'exportPdfReady'), t('en', 'exportPdfReady'));
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrintStatement = () => {
    onClose();
    window.setTimeout(() => {
      window.print();
    }, 180);
  };

  const handleExportCsv = () => {
    const csv = buildTransactionsCsv({
      transactions,
      accounts,
      categories,
      lang: prefs.language,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerCsvDownload(csv, `masareefak-transactions-${stamp}.csv`);
    showNotice(t('ar', 'csvExported'), t('en', 'csvExported'));
  };

  const handleExportJson = async () => {
    const snapshot = await exportFullDatabaseSnapshot({ includeReceipts });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerJsonDownload(snapshot, `masareefak-backup-${stamp}.json`);
    await updateSettings({ lastBackupAt: new Date().toISOString() });
    showNotice('تم تصدير النسخة الاحتياطية JSON', 'JSON backup exported');
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoreError('');
    setRestoring(true);
    try {
      const rawText = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        setRestoreError(t(prefs.language, 'restoreInvalidError'));
        return;
      }

      const validation = validateBackupSnapshot(parsed);
      if (!validation.ok || !validation.snapshot) {
        setRestoreError(t(prefs.language, 'restoreInvalidError'));
        return;
      }

      await restoreBackupSnapshot(validation.snapshot);
      setRestoreError('');
    } catch {
      setRestoreError(t(prefs.language, 'restoreInvalidError'));
    } finally {
      setRestoring(false);
    }
  };

  const handleCopyText = async (text: string, msgAr: string, msgEn: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      showNotice(msgAr, msgEn);
    } catch {
      showNotice(msgAr, msgEn);
    }
  };

  const handleEnablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    const cleanNew = newPin.replace(/\D/g, '');
    const cleanConfirm = confirmPin.replace(/\D/g, '');
    if (cleanNew.length !== pinLength) {
      setPinError(
        isAr
          ? `أدخل ${pinLength} أرقام بالضبط`
          : `Enter exactly ${pinLength} digits`
      );
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setPinError(t(prefs.language, 'pinMismatch'));
      return;
    }

    try {
      const { config, recoveryCodePlain } = await createPinLockConfig(
        cleanNew,
        pinLength,
        autoLockMinutes
      );
      savePinLockConfig(config);
      onPinConfigChange(config);
      setJustCreatedRecoveryCode(recoveryCodePlain);
      setNewPin('');
      setConfirmPin('');
      showNotice('تم تفعيل رمز القفل المحلي', 'Local PIN Lock enabled');
    } catch {
      setPinError(t(prefs.language, 'pinMismatch'));
    }
  };

  const handleUpdateAutoLock = (mins: AutoLockMinutes) => {
    if (!pinConfig) return;
    const next: PinLockConfig = {
      ...pinConfig,
      autoLockMinutes: mins,
      updatedAt: new Date().toISOString(),
    };
    savePinLockConfig(next);
    onPinConfigChange(next);
  };

  const handleDisablePin = () => {
    savePinLockConfig(null);
    onPinConfigChange(null);
    setJustCreatedRecoveryCode(null);
    showNotice('تم إيقاف رمز القفل', 'PIN Lock disabled');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(prefs.language, 'settings')}
      onClick={onClose}
    >
      <div
        className="ios-elevated flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ios-hairline-b flex shrink-0 items-center justify-between px-5 py-4">
          <h2 className="text-base font-bold text-[var(--label-primary)]">
            {t(prefs.language, 'settings')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(prefs.language, 'close')}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--label-secondary)] hover:bg-[var(--bg-tertiary)]/50"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 pb-safe">
          {/* Appearance */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'appearance')}
            </h3>
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[var(--bg-grouped)] p-1">
              {(
                [
                  ['auto', 'themeAuto'],
                  ['light', 'themeLight'],
                  ['dark', 'themeDark'],
                ] as Array<[ThemeMode, 'themeAuto' | 'themeLight' | 'themeDark']>
              ).map(([mode, labelKey]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                    prefs.theme === mode
                      ? 'bg-[var(--bg-card)] text-[var(--label-primary)] shadow-xs'
                      : 'text-[var(--label-secondary)]'
                  }`}
                >
                  {t(prefs.language, labelKey)}
                </button>
              ))}
            </div>
          </section>

          {/* Language */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'languageLabel')}
            </h3>
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--bg-grouped)] p-1">
              {(
                [
                  ['ar', 'العربية'],
                  ['en', 'English'],
                ] as Array<[Language, string]>
              ).map(([lang, label]) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                    prefs.language === lang
                      ? 'bg-[var(--bg-card)] text-[var(--label-primary)] shadow-xs'
                      : 'text-[var(--label-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* Numerals & Saudi Riyal Display */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'numeralsLabel')}
              </h3>
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--bg-grouped)] p-1">
                {(
                  [
                    ['latn', 'numeralsWestern'],
                    ['arab', 'numeralsArabic'],
                  ] as Array<[NumeralStyle, 'numeralsWestern' | 'numeralsArabic']>
                ).map(([style, labelKey]) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setNumeralStyle(style)}
                    className={`min-h-[42px] rounded-xl px-2 text-xs font-semibold transition-colors ${
                      prefs.numeralStyle === style
                        ? 'bg-[var(--bg-card)] text-[var(--label-primary)] shadow-xs'
                        : 'text-[var(--label-secondary)]'
                    }`}
                  >
                    {t(prefs.language, labelKey)}
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'riyalFormatLabel')}
              </h3>
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--bg-grouped)] p-1">
                {(
                  [
                    ['svg', 'riyalSvg'],
                    ['text', 'riyalText'],
                  ] as Array<[CurrencyDisplayMode, 'riyalSvg' | 'riyalText']>
                ).map(([mode, labelKey]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCurrencyDisplayMode(mode)}
                    className={`min-h-[42px] rounded-xl px-2 text-xs font-semibold transition-colors ${
                      prefs.currencyDisplayMode === mode
                        ? 'bg-[var(--bg-card)] text-[var(--label-primary)] shadow-xs'
                        : 'text-[var(--label-secondary)]'
                    }`}
                  >
                    {t(prefs.language, labelKey)}
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Payday & Monthly Income Target */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'paydayLabel')}
              <input
                type="number"
                min={1}
                max={28}
                value={settings.paydayOfMonth}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(28, parseInt(e.target.value, 10) || 27));
                  void updateSettings({ paydayOfMonth: val });
                }}
                className="mt-1.5 min-h-[46px] w-full rounded-2xl bg-[var(--bg-grouped)] px-3.5 text-sm font-bold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
              />
            </label>

            <label className="block text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'monthlyTargetLabel')}
              <input
                type="number"
                min={0}
                step={100}
                value={settings.monthlyIncomeTarget}
                onChange={(e) => {
                  const val = Math.max(0, parseFloat(e.target.value) || 0);
                  void updateSettings({ monthlyIncomeTarget: val });
                }}
                className="mt-1.5 min-h-[46px] w-full rounded-2xl bg-[var(--bg-grouped)] px-3.5 text-sm font-bold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
              />
            </label>
          </section>

          {/* Local PIN Lock (Web Crypto SHA-256) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'pinLockSection')}
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  pinConfig?.enabled
                    ? 'bg-[var(--tint-green)]/14 text-[var(--tint-green)]'
                    : 'bg-[var(--bg-grouped)] text-[var(--label-secondary)]'
                }`}
              >
                {pinConfig?.enabled ? (
                  <>
                    <ShieldCheck size={12} aria-hidden="true" />
                    <span>{t(prefs.language, 'pinLockEnabled')}</span>
                  </>
                ) : (
                  <span>{t(prefs.language, 'pinLockDisabled')}</span>
                )}
              </span>
            </div>

            <div className="space-y-3 rounded-2xl bg-[var(--bg-grouped)] p-4">
              {justCreatedRecoveryCode && (
                <div className="space-y-2 rounded-2xl bg-[var(--tint-orange)]/12 p-3.5 ring-1 ring-[var(--tint-orange)]/30">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--tint-orange)]">
                    <KeyRound size={15} aria-hidden="true" />
                    <span>{t(prefs.language, 'pinRecoveryTitle')}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--label-primary)]">
                    {t(prefs.language, 'pinRecoveryWarn')}
                  </p>
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-card)] px-3 py-2">
                    <code
                      dir="ltr"
                      className="inline-block font-mono text-sm font-bold tracking-wider text-[var(--label-primary)]"
                    >
                      {justCreatedRecoveryCode}
                    </code>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(
                          justCreatedRecoveryCode,
                          t('ar', 'pinRecoveryCopied'),
                          t('en', 'pinRecoveryCopied')
                        )
                      }
                      className="flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--tint-blue)] px-3 text-[11px] font-bold text-white whitespace-nowrap"
                    >
                      <Copy size={13} aria-hidden="true" />
                      <span>{t(prefs.language, 'pinCopyRecovery')}</span>
                    </button>
                  </div>
                </div>
              )}

              {pinConfig?.enabled ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[var(--label-secondary)]">
                      {t(prefs.language, 'pinAutoLock')}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--bg-card)] p-1">
                      {(
                        [
                          [0, 'pinLockImmediate'],
                          [1, 'pinLock1Min'],
                          [5, 'pinLock5Min'],
                        ] as Array<[AutoLockMinutes, 'pinLockImmediate' | 'pinLock1Min' | 'pinLock5Min']>
                      ).map(([mins, key]) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => handleUpdateAutoLock(mins)}
                          className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                            pinConfig.autoLockMinutes === mins
                              ? 'bg-[var(--tint-blue)] text-white'
                              : 'text-[var(--label-secondary)]'
                          }`}
                        >
                          {t(prefs.language, key)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onLockNow();
                      }}
                      className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--tint-blue)] px-3 text-xs font-bold text-white"
                    >
                      <Lock size={15} aria-hidden="true" />
                      <span>{t(prefs.language, 'pinLockNow')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDisablePin}
                      className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--tint-red)]/14 px-3 text-xs font-bold text-[var(--tint-red)]"
                    >
                      <ShieldOff size={15} aria-hidden="true" />
                      <span>{t(prefs.language, 'pinDisableBtn')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleEnablePin} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="mb-1 text-[11px] font-semibold text-[var(--label-secondary)]">
                        {t(prefs.language, 'pinLengthLabel')}
                      </div>
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-card)] p-1">
                        {([4, 6] as PinLength[]).map((len) => (
                          <button
                            key={len}
                            type="button"
                            onClick={() => {
                              setPinLength(len);
                              setNewPin('');
                              setConfirmPin('');
                              setPinError('');
                            }}
                            className={`min-h-[36px] rounded-lg text-xs font-bold ${
                              pinLength === len
                                ? 'bg-[var(--tint-blue)] text-white'
                                : 'text-[var(--label-secondary)]'
                            }`}
                          >
                            {t(prefs.language, len === 4 ? 'pinDigits4' : 'pinDigits6')}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 text-[11px] font-semibold text-[var(--label-secondary)]">
                        {t(prefs.language, 'pinAutoLock')}
                      </div>
                      <div className="grid grid-cols-3 gap-0.5 rounded-xl bg-[var(--bg-card)] p-1">
                        {(
                          [
                            [0, 'pinLockImmediate'],
                            [1, 'pinLock1Min'],
                            [5, 'pinLock5Min'],
                          ] as Array<[AutoLockMinutes, 'pinLockImmediate' | 'pinLock1Min' | 'pinLock5Min']>
                        ).map(([mins, key]) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => setAutoLockMinutes(mins)}
                            className={`min-h-[36px] rounded-lg px-1 text-[10px] font-bold ${
                              autoLockMinutes === mins
                                ? 'bg-[var(--tint-blue)] text-white'
                                : 'text-[var(--label-secondary)]'
                            }`}
                          >
                            {t(prefs.language, key)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      dir="ltr"
                      maxLength={pinLength}
                      value={newPin}
                      onChange={(e) => {
                        setPinError('');
                        setNewPin(e.target.value.replace(/\D/g, '').slice(0, pinLength));
                      }}
                      placeholder={t(prefs.language, 'pinEnterNew')}
                      aria-label={t(prefs.language, 'pinEnterNew')}
                      className="min-h-[44px] w-full rounded-xl bg-[var(--bg-card)] px-3 text-center text-sm font-bold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      dir="ltr"
                      maxLength={pinLength}
                      value={confirmPin}
                      onChange={(e) => {
                        setPinError('');
                        setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, pinLength));
                      }}
                      placeholder={t(prefs.language, 'pinConfirmNew')}
                      aria-label={t(prefs.language, 'pinConfirmNew')}
                      className="min-h-[44px] w-full rounded-xl bg-[var(--bg-card)] px-3 text-center text-sm font-bold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
                    />
                  </div>

                  {pinError && (
                    <p className="text-xs font-semibold text-[var(--tint-red)]">{pinError}</p>
                  )}

                  <button
                    type="submit"
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--tint-blue)] text-xs font-bold text-white"
                  >
                    <Lock size={15} aria-hidden="true" />
                    <span>{t(prefs.language, 'pinEnableBtn')}</span>
                  </button>
                </form>
              )}
            </div>
          </section>

          {/* iOS Shortcuts & Apple Pay Automation Guide */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, 'shortcutsTitle')}
            </h3>
            <div className="space-y-3 rounded-2xl bg-[var(--bg-grouped)] p-4">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--tint-blue)]/14 text-[var(--tint-blue)]">
                  <Zap size={16} aria-hidden="true" />
                </span>
                <p className="text-xs leading-relaxed text-[var(--label-secondary)]">
                  {t(prefs.language, 'shortcutsDesc')}
                </p>
              </div>
              <div
                dir="ltr"
                className="rounded-xl bg-[var(--bg-card)] px-3 py-2.5 font-mono text-[11px] break-all text-[var(--label-primary)] ring-1 ring-[var(--separator)]"
              >
                {shortcutUrlTemplate}
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleCopyText(
                    shortcutUrlTemplate,
                    t('ar', 'shortcutsCopied'),
                    t('en', 'shortcutsCopied')
                  )
                }
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--bg-card)] text-xs font-bold text-[var(--tint-blue)] ring-1 ring-[var(--separator)] active:bg-[var(--bg-tertiary)]/50"
              >
                <Copy size={14} aria-hidden="true" />
                <span>{t(prefs.language, 'shortcutsCopyUrl')}</span>
              </button>
            </div>
          </section>

          {/* PWA Install Prompt */}
          {!isInstalled && (isInstallable || isIOS) && (
            <section className="rounded-2xl bg-[var(--tint-blue)]/10 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--tint-blue)]">
                  <Smartphone size={18} aria-hidden="true" />
                  <span>{t(prefs.language, 'pwaInstallTitle')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isInstallable) void install();
                    else setShowIosGuide((s) => !s);
                  }}
                  className="min-h-[40px] rounded-xl bg-[var(--tint-blue)] px-3.5 text-xs font-semibold text-white whitespace-nowrap"
                >
                  {t(prefs.language, 'pwaInstallButton')}
                </button>
              </div>
              {showIosGuide && (
                <p className="mt-2.5 text-xs text-[var(--label-secondary)]">
                  {t(prefs.language, 'pwaIosGuideBody')}
                </p>
              )}
            </section>
          )}

          {/* Data Ownership, Export & Storage */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'dataAndReports')}
              </h3>
              {backupDue ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--tint-orange)]/15 px-2.5 py-0.5 text-[11px] font-bold text-[var(--tint-orange)]">
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{t(prefs.language, 'backupReminderBadge')}</span>
                </span>
              ) : settings.lastBackupAt ? (
                <span className="text-[11px] text-[var(--label-secondary)]">
                  {t(prefs.language, 'lastBackupLabel')}:{' '}
                  <span dir="ltr" className="inline-block tabular-nums">
                    {settings.lastBackupAt.slice(0, 10)}
                  </span>
                </span>
              ) : null}
            </div>

            {/* Persistent Storage Status Card */}
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-grouped)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <HardDrive size={18} className="shrink-0 text-[var(--tint-blue)]" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-[var(--label-primary)]">
                    {t(prefs.language, 'storageStatusTitle')}
                  </div>
                  <div className="text-[11px] text-[var(--label-secondary)]">
                    {storageInfo.usage !== null ? (
                      <>
                        {t(prefs.language, 'storageUsageLabel')}:{' '}
                        <span dir="ltr" className="inline-block font-semibold tabular-nums">
                          {formatByteSize(storageInfo.usage)}
                          {storageInfo.quota ? ` / ${formatByteSize(storageInfo.quota)}` : ''}
                        </span>
                      </>
                    ) : (
                      t(prefs.language, 'storageStandard')
                    )}
                  </div>
                </div>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  storageInfo.persisted
                    ? 'bg-[var(--tint-green)]/14 text-[var(--tint-green)]'
                    : 'bg-[var(--bg-card)] text-[var(--label-secondary)]'
                }`}
              >
                {storageInfo.persisted && <CheckCircle2 size={12} aria-hidden="true" />}
                <span>
                  {t(
                    prefs.language,
                    storageInfo.persisted ? 'storagePersisted' : 'storageStandard'
                  )}
                </span>
              </span>
            </div>

            {/* Receipts Embedding Toggle + Estimated Backup Size */}
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[var(--bg-grouped)] px-4 py-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--label-primary)]">
                  {t(prefs.language, 'includeReceiptsInBackup')}
                </div>
                <div className="text-[11px] text-[var(--label-secondary)]">
                  {t(prefs.language, 'estimatedSize')}:{' '}
                  <span dir="ltr" className="inline-block font-semibold tabular-nums">
                    {formatByteSize(estimatedBackupSize)}
                  </span>
                  {receiptStats.count > 0 && (
                    <span className="ms-1.5">
                      ({receiptStats.count} {isAr ? 'إيصال' : 'receipts'})
                    </span>
                  )}
                </div>
              </div>
              <input
                type="checkbox"
                checked={includeReceipts}
                onChange={(e) => setIncludeReceipts(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-[var(--tint-blue)]"
              />
            </label>

            {restoreError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl bg-[var(--tint-red)]/12 px-4 py-3 text-xs font-semibold text-[var(--tint-red)]"
              >
                <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{restoreError}</span>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreFileChange}
              aria-label={t(prefs.language, 'restoreJsonBackup')}
              className="hidden"
            />

            <div className="divide-y divide-[var(--separator)] overflow-hidden rounded-2xl bg-[var(--bg-grouped)]">
              <button
                type="button"
                onClick={handlePrintStatement}
                className="flex min-h-[52px] w-full items-center gap-3 px-4 text-start text-sm font-semibold text-[var(--tint-blue)] active:bg-[var(--bg-tertiary)]/50"
              >
                <Printer size={18} aria-hidden="true" />
                <span>{t(prefs.language, 'printMonthlyStatement')}</span>
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                disabled={exportingPdf}
                className="flex min-h-[52px] w-full items-center gap-3 px-4 text-start text-sm font-medium text-[var(--label-primary)] active:bg-[var(--bg-tertiary)]/50"
              >
                <FileDown size={18} aria-hidden="true" />
                <span>{t(prefs.language, 'exportPdfReport')}</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="flex min-h-[52px] w-full items-center gap-3 px-4 text-start text-sm font-medium text-[var(--label-primary)] active:bg-[var(--bg-tertiary)]/50"
              >
                <FileSpreadsheet size={18} aria-hidden="true" />
                <span>{t(prefs.language, 'exportCsvExcel')}</span>
              </button>

              <button
                type="button"
                onClick={handleExportJson}
                className="flex min-h-[52px] w-full items-center gap-3 px-4 text-start text-sm font-medium text-[var(--label-primary)] active:bg-[var(--bg-tertiary)]/50"
              >
                <Download size={18} aria-hidden="true" />
                <span>{t(prefs.language, 'exportJsonBackup')}</span>
              </button>

              <button
                type="button"
                disabled={restoring}
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[52px] w-full items-center gap-3 px-4 text-start text-sm font-medium text-[var(--label-primary)] active:bg-[var(--bg-tertiary)]/50"
              >
                <Upload size={18} aria-hidden="true" />
                <span>{t(prefs.language, 'restoreJsonBackup')}</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  await resetToSampleData();
                  onClose();
                }}
                className="flex min-h-[52px] w-full items-center gap-3 px-4 text-start text-sm font-medium text-[var(--tint-orange)] active:bg-[var(--bg-tertiary)]/50"
              >
                <RotateCcw size={18} aria-hidden="true" />
                <span>{t(prefs.language, 'resetSampleData')}</span>
              </button>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="flex min-h-[52px] w-full items-center gap-3 px-4 text-start text-sm font-semibold text-[var(--tint-red)] active:bg-[var(--bg-tertiary)]/50"
                >
                  <Trash2 size={18} aria-hidden="true" />
                  <span>{t(prefs.language, 'clearAllData')}</span>
                </button>
              ) : (
                <div className="space-y-2.5 p-4">
                  <p className="text-xs font-medium text-[var(--label-primary)]">
                    {t(prefs.language, 'confirmClearData')}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="min-h-[42px] flex-1 rounded-xl bg-[var(--bg-tertiary)] text-xs font-semibold text-[var(--label-primary)]"
                    >
                      {t(prefs.language, 'cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await clearSampleAndStartFresh();
                        setConfirmClear(false);
                        onClose();
                      }}
                      className="min-h-[42px] flex-1 rounded-xl bg-[var(--tint-red)] text-xs font-semibold text-white"
                    >
                      {t(prefs.language, 'confirm')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
