import React, { useEffect, useState } from 'react';
import { Delete, KeyRound, Lock } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import {
  verifyPin,
  verifyRecoveryCode,
  type PinLockConfig,
} from '../utils/pinSecurity';

interface PinLockScreenProps {
  config: PinLockConfig;
  onUnlock: () => void;
  onRecoveryReset: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  config,
  onUnlock,
  onRecoveryReset,
}) => {
  const { prefs } = useFinance();
  const [digits, setDigits] = useState('');
  const [shaking, setShaking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');

  const targetLen = config.pinLength;

  useEffect(() => {
    if (digits.length !== targetLen) return;
    let cancelled = false;
    void verifyPin(digits, config).then((ok) => {
      if (cancelled) return;
      if (ok) {
        setDigits('');
        setErrorMsg('');
        onUnlock();
      } else {
        setShaking(true);
        setErrorMsg(t(prefs.language, 'pinWrongAttempt'));
        window.setTimeout(() => {
          setShaking(false);
          setDigits('');
        }, 420);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [digits, targetLen, config, onUnlock, prefs.language]);

  const handleDigit = (d: string) => {
    setErrorMsg('');
    if (digits.length >= targetLen) return;
    setDigits((prev) => prev + d);
  };

  const handleBackspace = () => {
    setErrorMsg('');
    setDigits((prev) => prev.slice(0, -1));
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const ok = await verifyRecoveryCode(recoveryInput, config);
    if (ok) {
      setRecoveryInput('');
      setRecoveryMode(false);
      onRecoveryReset();
    } else {
      setShaking(true);
      setErrorMsg(t(prefs.language, 'pinRecoveryInvalid'));
      window.setTimeout(() => setShaking(false), 420);
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div
      className="no-print fixed inset-0 z-[90] flex flex-col items-center justify-center p-6"
      role="dialog"
      aria-modal="true"
      aria-label={t(prefs.language, 'pinUnlockTitle')}
      style={{
        backgroundColor: 'var(--glass-bg)',
        backdropFilter: 'blur(32px) saturate(180%)',
        WebkitBackdropFilter: 'blur(32px) saturate(180%)',
      }}
    >
      <div className="w-full max-w-xs space-y-6 text-center">
        <div className="flex flex-col items-center gap-2">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--tint-blue)]/14 text-[var(--tint-blue)]">
            {recoveryMode ? (
              <KeyRound size={26} aria-hidden="true" />
            ) : (
              <Lock size={26} aria-hidden="true" />
            )}
          </div>
          <h2 className="text-lg font-bold text-[var(--label-primary)]">
            {t(prefs.language, recoveryMode ? 'pinRecoveryTitle' : 'pinUnlockTitle')}
          </h2>
          <p className="text-xs text-[var(--label-secondary)]">
            {t(prefs.language, 'appName')}
          </p>
        </div>

        {recoveryMode ? (
          <form onSubmit={handleRecoverySubmit} className="space-y-3">
            <input
              type="text"
              dir="ltr"
              value={recoveryInput}
              onChange={(e) => {
                setErrorMsg('');
                setRecoveryInput(e.target.value);
              }}
              placeholder={t(prefs.language, 'pinRecoveryPlaceholder')}
              aria-label={t(prefs.language, 'pinRecoveryTitle')}
              className={`min-h-[48px] w-full rounded-2xl bg-[var(--bg-card)] px-4 text-center font-mono text-base font-bold uppercase text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)] ${
                shaking ? 'animate-pin-shake' : ''
              }`}
            />

            {errorMsg && (
              <p className="text-xs font-semibold text-[var(--tint-red)]">{errorMsg}</p>
            )}

            <button
              type="submit"
              className="min-h-[48px] w-full rounded-2xl bg-[var(--tint-blue)] text-sm font-bold text-white"
            >
              {t(prefs.language, 'pinRecoveryUnlockBtn')}
            </button>

            <button
              type="button"
              onClick={() => {
                setRecoveryMode(false);
                setErrorMsg('');
              }}
              className="min-h-[42px] w-full text-xs font-semibold text-[var(--label-secondary)]"
            >
              {t(prefs.language, 'cancel')}
            </button>
          </form>
        ) : (
          <>
            {/* Passcode Dots */}
            <div
              className={`flex items-center justify-center gap-3.5 py-2 ${
                shaking ? 'animate-pin-shake' : ''
              }`}
              dir="ltr"
              aria-label={`${digits.length} / ${targetLen}`}
            >
              {Array.from({ length: targetLen }).map((_, i) => {
                const filled = i < digits.length;
                return (
                  <span
                    key={i}
                    className={`h-3.5 w-3.5 rounded-full border transition-all duration-150 ${
                      filled
                        ? 'scale-110 border-[var(--tint-blue)] bg-[var(--tint-blue)]'
                        : 'border-[var(--label-secondary)] bg-transparent'
                    }`}
                  />
                );
              })}
            </div>

            <div className="min-h-[20px]">
              {errorMsg && (
                <p className="text-xs font-semibold text-[var(--tint-red)]">{errorMsg}</p>
              )}
            </div>

            {/* Authentic iOS Circular Keypad */}
            <div className="mx-auto grid max-w-[260px] grid-cols-3 gap-3.5" dir="ltr">
              {keys.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleDigit(k)}
                  aria-label={`PIN ${k}`}
                  className="ios-card flex h-[68px] w-[68px] items-center justify-center justify-self-center rounded-full text-2xl font-semibold text-[var(--label-primary)] tabular-nums transition-transform active:scale-95 active:bg-[var(--bg-tertiary)]"
                >
                  {k}
                </button>
              ))}
              <div />
              <button
                type="button"
                onClick={() => handleDigit('0')}
                aria-label="PIN 0"
                className="ios-card flex h-[68px] w-[68px] items-center justify-center justify-self-center rounded-full text-2xl font-semibold text-[var(--label-primary)] tabular-nums transition-transform active:scale-95 active:bg-[var(--bg-tertiary)]"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Backspace"
                className="flex h-[68px] w-[68px] items-center justify-center justify-self-center rounded-full text-[var(--label-primary)] active:scale-95"
              >
                <Delete size={22} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setRecoveryMode(true);
                setErrorMsg('');
              }}
              className="min-h-[44px] w-full text-xs font-semibold text-[var(--tint-blue)]"
            >
              {t(prefs.language, 'pinForgotAction')}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
