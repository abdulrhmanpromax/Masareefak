import React from 'react';
import {
  CURRENCY_META,
  type CurrencyCode,
  type CurrencyDisplayMode,
  type Language,
  type NumeralStyle,
} from '../types/finance';
import { formatNumber } from '../utils/hijri';
import { SaudiRiyalSymbol } from './SaudiRiyalSymbol';

interface CurrencyAmountProps {
  amount: number;
  currency?: CurrencyCode;
  lang: Language;
  numeralStyle: NumeralStyle;
  currencyDisplayMode: CurrencyDisplayMode;
  privacyMasked?: boolean;
  showSign?: boolean;
  decimals?: number;
  className?: string;
}

/**
 * Formats currency amounts with strict tabular numerals and SAMA visual ordering:
 * - In SVG mode for SAR, places <SaudiRiyalSymbol /> strictly to the visual LEFT of the number
 *   (and strictly to the LEFT of the minus sign for negative numbers) using dir="ltr".
 * - Masks sensitive figures cleanly when privacyMasked is active.
 */
export const CurrencyAmount: React.FC<CurrencyAmountProps> = ({
  amount,
  currency = 'SAR',
  lang,
  numeralStyle,
  currencyDisplayMode,
  privacyMasked = false,
  showSign = false,
  decimals = 2,
  className = '',
}) => {
  if (privacyMasked) {
    return (
      <span
        dir="ltr"
        className={`inline-flex shrink-0 items-baseline gap-1 whitespace-nowrap tabular-nums select-none ${className}`}
        aria-label={lang === 'ar' ? 'مبلغ مخفي' : 'Hidden amount'}
      >
        {currency === 'SAR' && currencyDisplayMode === 'svg' ? (
          <SaudiRiyalSymbol className="opacity-70" />
        ) : null}
        <span>••••</span>
      </span>
    );
  }

  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  const formattedNumber = formatNumber(absAmount, lang, numeralStyle, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  const signStr = isNegative ? '−' : showSign && amount > 0 ? '+' : '';
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.SAR;

  if (currency === 'SAR' && currencyDisplayMode === 'svg') {
    return (
      <span
        dir="ltr"
        className={`inline-flex shrink-0 items-baseline gap-1 whitespace-nowrap tabular-nums ${className}`}
      >
        <SaudiRiyalSymbol className="text-[0.88em]" />
        <span>
          {signStr}
          {formattedNumber}
        </span>
      </span>
    );
  }

  const textUnit = lang === 'ar' ? meta.symbolAr : meta.symbolEn;
  return (
    <span
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={`inline-flex shrink-0 items-baseline gap-1 whitespace-nowrap tabular-nums ${className}`}
    >
      <span dir="ltr">
        {signStr}
        {formattedNumber}
      </span>
      <span className="text-[0.78em] font-medium opacity-75">{textUnit}</span>
    </span>
  );
};
