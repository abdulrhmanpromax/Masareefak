import type { Language, NumeralStyle } from '../types/finance';

export function getLocaleTag(lang: Language, numeralStyle: NumeralStyle): string {
  const base = lang === 'ar' ? 'ar-SA' : 'en-US';
  return `${base}-u-nu-${numeralStyle}`;
}

export function formatNumber(
  value: number,
  lang: Language,
  numeralStyle: NumeralStyle,
  options?: Intl.NumberFormatOptions
): string {
  const locale = getLocaleTag(lang, numeralStyle);
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return value.toFixed(options?.maximumFractionDigits ?? 2);
  }
}

export function formatDualDateHeader(
  date: Date,
  lang: Language,
  numeralStyle: NumeralStyle
): { hijri: string; gregorian: string } {
  const hijriLocale =
    lang === 'ar'
      ? `ar-SA-u-ca-islamic-umalqura-nu-${numeralStyle}`
      : `en-US-u-ca-islamic-umalqura-nu-${numeralStyle}`;
  const gregLocale =
    lang === 'ar'
      ? `ar-SA-u-ca-gregory-nu-${numeralStyle}`
      : `en-US-u-ca-gregory-nu-${numeralStyle}`;

  let hijri = '';
  let gregorian = '';
  try {
    hijri = new Intl.DateTimeFormat(hijriLocale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    hijri = '';
  }

  try {
    gregorian = new Intl.DateTimeFormat(gregLocale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date);
  } catch {
    gregorian = date.toISOString().slice(0, 10);
  }

  return { hijri, gregorian };
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateISO(dateISO: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function formatFriendlyDate(
  dateISO: string,
  lang: Language,
  numeralStyle: NumeralStyle,
  todayISO: string
): string {
  if (dateISO === todayISO) {
    return lang === 'ar' ? 'اليوم' : 'Today';
  }
  const todayDate = parseDateISO(todayISO);
  const yesterdayDate = new Date(todayDate);
  yesterdayDate.setDate(todayDate.getDate() - 1);
  if (dateISO === formatDateISO(yesterdayDate)) {
    return lang === 'ar' ? 'أمس' : 'Yesterday';
  }
  const date = parseDateISO(dateISO);
  const locale =
    lang === 'ar'
      ? `ar-SA-u-ca-gregory-nu-${numeralStyle}`
      : `en-US-u-ca-gregory-nu-${numeralStyle}`;
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date);
  } catch {
    return dateISO;
  }
}

export function formatMonthYear(
  year: number,
  monthZeroBased: number,
  lang: Language,
  numeralStyle: NumeralStyle
): string {
  const date = new Date(year, monthZeroBased, 1, 12, 0, 0);
  const locale =
    lang === 'ar'
      ? `ar-SA-u-ca-gregory-nu-${numeralStyle}`
      : `en-US-u-ca-gregory-nu-${numeralStyle}`;
  try {
    return new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return `${year}-${monthZeroBased + 1}`;
  }
}
