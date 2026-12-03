import type { CurrencyCode, ImportanceLevel } from '../types/finance';

export interface ParsedBankSms {
  success: boolean;
  amount: number | null;
  currency: CurrencyCode;
  type: 'expense' | 'income';
  merchant: string;
  bankNameAr: string;
  bankNameEn: string;
  matchedCategoryId: string;
  matchedImportance: ImportanceLevel;
  rawText: string;
}

export interface SmsSample {
  id: string;
  labelAr: string;
  labelEn: string;
  text: string;
}

export const BANK_SMS_SAMPLES: SmsSample[] = [
  {
    id: 'alrajhi_pos_ar',
    labelAr: 'شراء الراجحي (عربي)',
    labelEn: 'Al Rajhi POS (AR)',
    text: 'مصرف الراجحي\nشراء عبر نقاط البيع\nبطاقة: 4821\nمبلغ: 148.50 SAR\nلدى: PANDA SUPERMARKET\nفي: 01/12/2026 14:22\nالرصيد المتبقي: 14,320.50 SAR',
  },
  {
    id: 'snb_applepay_en',
    labelAr: 'SNB Apple Pay (إنجليزي)',
    labelEn: 'SNB Apple Pay (EN)',
    text: 'SNB AlAhli: Apple Pay Purchase of SAR 34.00 at HALF MILLION CAFE on card *9014. Available Bal: SAR 8,940.00. Never share OTP 482910.',
  },
  {
    id: 'alinma_deposit_ar',
    labelAr: 'إيداع الإنماء (عربي)',
    labelEn: 'Alinma Deposit (AR)',
    text: 'مصرف الإنماء\nحوالة واردة - راتب شهري\nبمبلغ 16,500.00 ريال\nالجهة: شركة تقنية متقدمة\nالرصيد الحالي: 24,890.00 ريال',
  },
];

interface MerchantRule {
  patterns: RegExp[];
  displayNameAr: string;
  displayNameEn: string;
  categoryId: string;
  importance: ImportanceLevel;
}

const SAUDI_MERCHANT_CATALOG: MerchantRule[] = [
  {
    patterns: [/panda/i, /بنده/, /danube/i, /الدانوب/, /tamimi/i, /التميمي/, /othaim/i, /العثيم/, /lulu/i, /لولو/, /carrefour/i, /كارفور/, /nesto/i, /نستو/, /bin dawood/i, /بن داود/],
    displayNameAr: 'سوبرماركت ومقاضي',
    displayNameEn: 'Supermarket',
    categoryId: 'cat_groceries',
    importance: 'essential',
  },
  {
    patterns: [/hungerstation/i, /هنقرستيشن/, /jahez/i, /جاهز/, /keeta/i, /كيتا/, /toyou/i, /تويو/, /albaik/i, /البيك/, /maestro/i, /مايسترو/, /mcdonald/i, /ماكدونالدز/, /kudu/i, /كودو/, /herfy/i, /هرفي/, /shawarmer/i, /شاورمر/],
    displayNameAr: 'مطاعم وتوصيل',
    displayNameEn: 'Dining & Delivery',
    categoryId: 'cat_dining',
    importance: 'normal',
  },
  {
    patterns: [/half million/i, /هاف مليون/, /barn'?s/i, /بارنز/, /starbucks/i, /ستاربكس/, /dunkin/i, /دانكن/, /tim hortons/i, /تيم هورتنز/, /kayan/i, /كيان/, /cafe/i, /coffee/i, /قهوة/, /كافيه/],
    displayNameAr: 'قهوة ومشروبات',
    displayNameEn: 'Coffee & Cafe',
    categoryId: 'cat_coffee',
    importance: 'non_essential',
  },
  {
    patterns: [/sasco/i, /sascco/i, /ساسكو/, /aldrees/i, /الدريس/, /aramco/i, /أرامكو/, /petromin/i, /بترومين/, /fuel/i, /وقود/, /بنزين/, /uber/i, /أوبر/, /careem/i, /كريم/, /jeeny/i, /جيني/],
    displayNameAr: 'وقود ومواصلات',
    displayNameEn: 'Fuel & Transport',
    categoryId: 'cat_fuel',
    importance: 'essential',
  },
  {
    patterns: [/\bstc\b/i, /mobily/i, /موبايلي/, /zain/i, /زين/, /salam/i, /\bsec\b/i, /الكهرباء/, /المياه/, /nwc/i, /سداد/, /sadad/i],
    displayNameAr: 'فواتير واتصالات',
    displayNameEn: 'Bills & Telecom',
    categoryId: 'cat_bills',
    importance: 'essential',
  },
  {
    patterns: [/jarir/i, /جرير/, /extra/i, /إكسترا/, /amazon/i, /أمازون/, /noon/i, /نون/, /ikea/i, /إيكيا/, /shein/i, /شي إن/, /apple/i, /أبل/],
    displayNameAr: 'تسوق وإلكترونيات',
    displayNameEn: 'Shopping',
    categoryId: 'cat_shopping',
    importance: 'non_essential',
  },
  {
    patterns: [/tabby/i, /تابي/, /tamara/i, /تمارا/, /mispay/i],
    displayNameAr: 'تقسيط BNPL',
    displayNameEn: 'BNPL Installment',
    categoryId: 'cat_shopping',
    importance: 'normal',
  },
  {
    patterns: [/nahdi/i, /النهدي/, /al-?dawaa/i, /الدواء/, /pharmacy/i, /صيدلية/, /hospital/i, /مستشفى/, /clinic/i, /عيادة/, /habib/i, /الحبيب/],
    displayNameAr: 'صحة وصيدلية',
    displayNameEn: 'Health & Pharmacy',
    categoryId: 'cat_health',
    importance: 'essential',
  },
];

const BANK_PATTERNS: Array<{ pattern: RegExp; ar: string; en: string }> = [
  { pattern: /الراجحي|alrajhi|rajhi/i, ar: 'مصرف الراجحي', en: 'Al Rajhi Bank' },
  { pattern: /الأهلي|الاهلي|\bsnb\b|alahli/i, ar: 'البنك الأهلي SNB', en: 'SNB AlAhli' },
  { pattern: /الإنماء|الانماء|alinma/i, ar: 'مصرف الإنماء', en: 'Alinma Bank' },
  { pattern: /الرياض|riyad/i, ar: 'بنك الرياض', en: 'Riyad Bank' },
  { pattern: /البلاد|albilad|bilad/i, ar: 'بنك البلاد', en: 'Bank Albilad' },
  { pattern: /stc\s*(?:bank|pay)|إس تي سي/i, ar: 'STC Bank', en: 'STC Bank' },
  { pattern: /برق|\bbarq\b/i, ar: 'محفظة برق', en: 'Barq' },
  { pattern: /\bd360\b|دال\s*360/i, ar: 'بنك D360', en: 'D360 Bank' },
];

function convertArabicIndicToWestern(str: string): string {
  const map: Record<string, string> = {
    '٠': '0',
    '١': '1',
    '٢': '2',
    '٣': '3',
    '٤': '4',
    '٥': '5',
    '٦': '6',
    '٧': '7',
    '٨': '8',
    '٩': '9',
    '٫': '.',
    '٬': ',',
  };
  return str.replace(/[٠-٩٫٬]/g, (ch) => map[ch] ?? ch);
}

function detectCurrency(text: string): CurrencyCode {
  if (/\bAED\b|درهم/i.test(text)) return 'AED';
  if (/\bKWD\b|دينار كويتي/i.test(text)) return 'KWD';
  if (/\bQAR\b|ريال قطري/i.test(text)) return 'QAR';
  if (/\bBHD\b|دينار بحريني/i.test(text)) return 'BHD';
  if (/\bOMR\b|ريال عماني/i.test(text)) return 'OMR';
  if (/\bEGP\b|جنيه مصري/i.test(text)) return 'EGP';
  if (/\bJOD\b|دينار أردني/i.test(text)) return 'JOD';
  if (/\bUSD\b|\$|دولار/i.test(text)) return 'USD';
  if (/\bEUR\b|€|يورو/i.test(text)) return 'EUR';
  if (/\bGBP\b|£|إسترليني/i.test(text)) return 'GBP';
  return 'SAR';
}

/**
 * Strip balance-after clauses, card digits, dates, and OTP segments before extracting transaction amount.
 */
function stripNoiseSegments(text: string): string {
  return text
    // Remove balance lines/segments
    .replace(/(?:الرصيد\s*(?:المتبقي|الحالي|المتاح)?|available\s*bal(?:ance)?|bal(?:ance)?|remaining)\s*[:\-]?\s*(?:SAR|AED|USD|EUR|GBP|ريال|ر\.س)?\s*[\d,.]+\s*(?:SAR|AED|USD|EUR|GBP|ريال|ر\.س)?/gi, ' ')
    // Remove OTP / verification codes
    .replace(/(?:otp|code|رمز\s*(?:التحقق|التأكيد|سري)|كود)\s*[:\-]?\s*\d{4,8}/gi, ' ')
    // Remove card masked digits & account suffixes
    .replace(/(?:بطاقة|بطاقه|card|حساب|acc(?:ount)?)\s*[:\-]?\s*[*xX#]?\d{3,6}/gi, ' ')
    // Remove dates and times
    .replace(/\b\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');
}

export function parseBankSms(rawInput: string): ParsedBankSms {
  const normalized = convertArabicIndicToWestern(rawInput).trim();

  // Detect bank
  let bankNameAr = 'بنك سعودي';
  let bankNameEn = 'Saudi Bank';
  for (const b of BANK_PATTERNS) {
    if (b.pattern.test(normalized)) {
      bankNameAr = b.ar;
      bankNameEn = b.en;
      break;
    }
  }

  // Detect income vs expense
  const incomeRegex =
    /(حوالة\s*واردة|إيداع|ايداع|راتب|استرداد|تم\s*إضافة|credit(?:ed)?\s*(?:to|with)|salary|deposit|received|incoming\s*transfer)/i;
  const expenseRegex =
    /(شراء|نقاط\s*البيع|سداد|خصم|سحب|مدى|apple\s*pay|purchase|pos\b|debit(?:ed)?|payment|paid|spent|transfer\s*out)/i;

  const isIncome = incomeRegex.test(normalized) && !expenseRegex.test(normalized);
  const type: 'expense' | 'income' = isIncome ? 'income' : 'expense';

  const cleanedForAmount = stripNoiseSegments(normalized);
  const currency = detectCurrency(cleanedForAmount);

  // Priority amount extraction patterns
  const amountPatterns: RegExp[] = [
    /(?:ب?مبلغ|amount|of|بقيمة)\s*[:\-]?\s*(?:SAR|AED|KWD|QAR|BHD|OMR|EGP|JOD|USD|EUR|GBP|ريال|ر\.س)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /(?:SAR|AED|KWD|QAR|BHD|OMR|EGP|JOD|USD|EUR|GBP|ريال|ر\.س)\s*([\d,]+(?:\.\d{1,2})?)/i,
    /([\d,]+(?:\.\d{1,2})?)\s*(?:SAR|AED|KWD|QAR|BHD|OMR|EGP|JOD|USD|EUR|GBP|ريال|ر\.س)/i,
  ];

  let amount: number | null = null;
  for (const pattern of amountPatterns) {
    const match = cleanedForAmount.match(pattern);
    if (match && match[1]) {
      const parsed = parseFloat(match[1].replace(/,/g, ''));
      if (Number.isFinite(parsed) && parsed > 0) {
        amount = Math.round(parsed * 100) / 100;
        break;
      }
    }
  }

  // Extract merchant name
  let merchant = '';
  const merchantPatterns: RegExp[] = [
    /(?:لدى|من\s*جهة|الجهة|التاجر|في\s*متجر)\s*[:\-]?\s*([^\n\r،,]+)/i,
    /\b(?:at|from|merchant)\s*[:\-]?\s*([A-Za-z0-9\u0600-\u06FF\s&'.\-]{2,40}?)(?:\s+(?:on|in|for|card|bal|available|ref)\b|[\n\r.,]|$)/i,
    /(?:^|\s)من\s+([A-Za-z0-9\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF\s&'.\-]{1,36}?)(?:\s+(?:بمبلغ|في|بطاقة|الرصيد)\b|[\n\r،,.]|$)/i,
  ];

  for (const pattern of merchantPatterns) {
    const m = normalized.match(pattern);
    if (m && m[1]) {
      merchant = m[1].trim().replace(/\s+/g, ' ');
      break;
    }
  }

  // Auto-match category from merchant catalog or income salary keyword
  let matchedCategoryId = type === 'income' ? 'cat_other_income' : 'cat_other';
  let matchedImportance: ImportanceLevel = type === 'income' ? 'essential' : 'normal';

  if (type === 'income') {
    if (/راتب|salary/i.test(normalized)) {
      matchedCategoryId = 'cat_salary';
      if (!merchant) merchant = 'الراتب الشهري';
    } else if (!merchant) {
      merchant = bankNameAr;
    }
  } else {
    for (const rule of SAUDI_MERCHANT_CATALOG) {
      if (rule.patterns.some((p) => p.test(normalized))) {
        matchedCategoryId = rule.categoryId;
        matchedImportance = rule.importance;
        if (!merchant) {
          merchant = rule.displayNameAr;
        }
        break;
      }
    }
  }

  return {
    success: amount !== null && amount > 0,
    amount,
    currency,
    type,
    merchant,
    bankNameAr,
    bankNameEn,
    matchedCategoryId,
    matchedImportance,
    rawText: rawInput,
  };
}
