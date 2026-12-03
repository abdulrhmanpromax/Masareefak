import type {
  Account,
  Category,
  Language,
  NumeralStyle,
  Transaction,
} from '../types/finance';
import type { CycleMetrics, SafeToSpendBreakdown } from './accounting';
import { formatDualDateHeader, formatNumber } from './hijri';

export interface PdfReportData {
  lang: Language;
  numeralStyle: NumeralStyle;
  accounts: Account[];
  balances: Record<string, number>;
  wealth: {
    totalLiquidSAR: number;
    totalAssetsSAR: number;
    totalCreditLiabilitiesSAR: number;
    netWorthSAR: number;
  };
  cycleMetrics: CycleMetrics;
  safeToSpend: SafeToSpendBreakdown;
  transactions: Transaction[];
  categories: Category[];
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Assemble one or more JPEG canvases into a valid binary PDF 1.4 document with zero external dependencies.
 * Every page is A4 (595.28 x 841.89 pt).
 */
function buildPdfFromJpegPages(pages: Array<{ bytes: Uint8Array; width: number; height: number }>): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let currentOffset = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    currentOffset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    currentOffset += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // Object allocation:
  // 1 = Catalog, 2 = Pages
  // For each page i (0..N-1):
  //   pageObj = 3 + i * 3
  //   imgObj = 4 + i * 3
  //   contentObj = 5 + i * 3
  const pageCount = pages.length;
  const pageRefs: string[] = [];
  for (let i = 0; i < pageCount; i++) {
    pageRefs.push(`${3 + i * 3} 0 R`);
  }

  const startObj = (objNum: number) => {
    offsets[objNum] = currentOffset;
    pushStr(`${objNum} 0 obj\n`);
  };

  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  startObj(2);
  pushStr(`<< /Type /Pages /Kids [ ${pageRefs.join(' ')} ] /Count ${pageCount} >>\nendobj\n`);

  const pageWidthPt = 595.28;
  const pageHeightPt = 841.89;

  for (let i = 0; i < pageCount; i++) {
    const pageObj = 3 + i * 3;
    const imgObj = 4 + i * 3;
    const contentObj = 5 + i * 3;
    const pg = pages[i];

    startObj(pageObj);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt.toFixed(2)} ${pageHeightPt.toFixed(2)}] ` +
        `/Resources << /XObject << /Im${i} ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    startObj(imgObj);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${pg.width} /Height ${pg.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.bytes.length} >>\nstream\n`
    );
    pushBytes(pg.bytes);
    pushStr('\nendstream\nendobj\n');

    const drawCmd = `q\n${pageWidthPt.toFixed(2)} 0 0 ${pageHeightPt.toFixed(2)} 0 0 cm\n/Im${i} Do\nQ\n`;
    const drawBytes = encoder.encode(drawCmd);
    startObj(contentObj);
    pushStr(`<< /Length ${drawBytes.length} >>\nstream\n`);
    pushBytes(drawBytes);
    pushStr('endstream\nendobj\n');
  }

  const totalObjs = 2 + pageCount * 3;
  const xrefOffset = currentOffset;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const output = new Uint8Array(totalLength);
  let pos = 0;
  for (const c of chunks) {
    output.set(c, pos);
    pos += c.length;
  }
  return output;
}

/**
 * Generates and downloads a crisp bilingual A4 Financial Report PDF directly offline.
 */
export async function exportFinancialReportPdf(data: PdfReportData): Promise<string> {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const isAr = data.lang === 'ar';
  const W = 1240; // A4 @ 150 DPI
  const H = 1754;
  const PAD = 72;
  const FONT = '"IBM Plex Sans Arabic", -apple-system, BlinkMacSystemFont, system-ui, sans-serif';

  const fmtAmt = (val: number, curr = 'SAR') => {
    const num = formatNumber(Math.abs(val), data.lang, data.numeralStyle, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const sign = val < 0 ? '-' : '';
    const unit = curr === 'SAR' ? (isAr ? 'ر.س' : 'SAR') : curr;
    return `${sign}${num} ${unit}`;
  };

  const catMap = new Map<string, Category>();
  for (const c of data.categories) catMap.set(c.id, c);
  const accMap = new Map<string, Account>();
  for (const a of data.accounts) accMap.set(a.id, a);

  const canvases: HTMLCanvasElement[] = [];

  const createPageCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.direction = isAr ? 'rtl' : 'ltr';
    canvases.push(canvas);
    return ctx;
  };

  const drawTextAligned = (
    ctx: CanvasRenderingContext2D,
    text: string,
    xStart: number,
    y: number,
    align: 'start' | 'end' = 'start'
  ) => {
    ctx.textAlign = align === 'start' ? (isAr ? 'right' : 'left') : isAr ? 'left' : 'right';
    const x =
      align === 'start'
        ? isAr
          ? W - xStart
          : xStart
        : isAr
          ? xStart
          : W - xStart;
    ctx.fillText(text, x, y);
  };

  // --- PAGE 1: Executive Financial Summary + Accounts + Top Categories ---
  let ctx = createPageCanvas();
  let y = PAD + 16;

  // Header bar
  const dualDate = formatDualDateHeader(new Date(), data.lang, data.numeralStyle);
  ctx.fillStyle = '#007AFF';
  ctx.fillRect(PAD, y - 34, W - PAD * 2, 6);
  y += 22;

  ctx.fillStyle = '#000000';
  ctx.font = `700 40px ${FONT}`;
  drawTextAligned(
    ctx,
    isAr ? 'مصاريفك — التقرير المالي الشامل' : 'Masareefak — Financial Report',
    PAD,
    y,
    'start'
  );

  ctx.fillStyle = '#6E6E73';
  ctx.font = `500 22px ${FONT}`;
  drawTextAligned(
    ctx,
    `${dualDate.hijri}  ·  ${dualDate.gregorian}`,
    PAD,
    y + 38,
    'start'
  );

  drawTextAligned(
    ctx,
    isAr
      ? `الدورة: ${data.safeToSpend.cycle.startDateISO} إلى ${data.safeToSpend.cycle.endDateISO}`
      : `Cycle: ${data.safeToSpend.cycle.startDateISO} to ${data.safeToSpend.cycle.endDateISO}`,
    PAD,
    y,
    'end'
  );

  y += 88;

  // Summary KPI Grid (2x2)
  const kpis = [
    {
      label: isAr ? 'إجمالي الرصيد المتاح' : 'Total Liquid Balance',
      value: fmtAmt(data.wealth.totalLiquidSAR),
      color: '#007AFF',
    },
    {
      label: isAr ? 'صافي الثروة' : 'Net Worth',
      value: fmtAmt(data.wealth.netWorthSAR),
      color: '#000000',
    },
    {
      label: isAr ? 'دخل الدورة' : 'Cycle Income',
      value: fmtAmt(data.cycleMetrics.cycleIncomeSAR),
      color: '#34C759',
    },
    {
      label: isAr ? 'صافي مصروف الدورة' : 'Net Cycle Expenses',
      value: fmtAmt(data.cycleMetrics.netExpensesSAR),
      color: '#FF3B30',
    },
  ];

  const cardGap = 24;
  const cardW = (W - PAD * 2 - cardGap) / 2;
  const cardH = 128;

  kpis.forEach((kpi, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const visualCol = isAr ? 1 - col : col;
    const cx = PAD + visualCol * (cardW + cardGap);
    const cy = y + row * (cardH + cardGap);

    ctx.fillStyle = '#F2F2F7';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, cardH, 20);
    ctx.fill();

    ctx.fillStyle = '#6E6E73';
    ctx.font = `500 22px ${FONT}`;
    ctx.textAlign = isAr ? 'right' : 'left';
    const textX = isAr ? cx + cardW - 28 : cx + 28;
    ctx.fillText(kpi.label, textX, cy + 46);

    ctx.fillStyle = kpi.color;
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(kpi.value, textX, cy + 96);
  });

  y += (cardH + cardGap) * 2 + 20;

  // Safe-to-Spend Strip
  ctx.fillStyle = '#F2F2F7';
  ctx.beginPath();
  ctx.roundRect(PAD, y, W - PAD * 2, 108, 20);
  ctx.fill();

  ctx.fillStyle = '#000000';
  ctx.font = `600 24px ${FONT}`;
  drawTextAligned(
    ctx,
    isAr ? 'المتاح للصرف اليوم' : 'Safe to Spend Today',
    PAD + 28,
    y + 44,
    'start'
  );
  ctx.fillStyle = '#6E6E73';
  ctx.font = `400 20px ${FONT}`;
  drawTextAligned(
    ctx,
    isAr
      ? `متبقي ${data.safeToSpend.remainingDays} يوم · فواتير وأقساط قادمة: ${fmtAmt(data.safeToSpend.upcomingBillsAndBnplSAR)}`
      : `${data.safeToSpend.remainingDays} days left · Upcoming bills & BNPL: ${fmtAmt(data.safeToSpend.upcomingBillsAndBnplSAR)}`,
    PAD + 28,
    y + 82,
    'start'
  );
  ctx.fillStyle = '#007AFF';
  ctx.font = `700 34px ${FONT}`;
  drawTextAligned(ctx, fmtAmt(data.safeToSpend.safeToSpendTodaySAR), PAD + 28, y + 66, 'end');

  y += 150;

  // Accounts Section
  ctx.fillStyle = '#000000';
  ctx.font = `700 28px ${FONT}`;
  drawTextAligned(ctx, isAr ? 'ملخص المحافظ والحسابات' : 'Accounts & Wallets Summary', PAD, y, 'start');
  y += 28;

  for (const acc of data.accounts) {
    const bal = data.balances[acc.id] ?? acc.initialBalance;
    y += 52;
    ctx.strokeStyle = '#E5E5EA';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD, y - 34);
    ctx.lineTo(W - PAD, y - 34);
    ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.font = `600 23px ${FONT}`;
    drawTextAligned(ctx, isAr ? acc.name : acc.nameEn, PAD + 8, y, 'start');

    ctx.fillStyle = bal < 0 ? '#FF3B30' : '#000000';
    ctx.font = `600 23px ${FONT}`;
    drawTextAligned(ctx, fmtAmt(bal, acc.currency), PAD + 8, y, 'end');
  }

  y += 66;

  // Category Spending Breakdown
  const catEntries = Object.entries(data.cycleMetrics.categoryNetSpendSAR).sort((a, b) => b[1] - a[1]);
  if (catEntries.length > 0) {
    ctx.fillStyle = '#000000';
    ctx.font = `700 28px ${FONT}`;
    drawTextAligned(
      ctx,
      isAr ? 'توزيع المصروفات حسب التصنيف (الدورة الحالية)' : 'Spending by Category (Active Cycle)',
      PAD,
      y,
      'start'
    );
    y += 26;

    for (const [catId, amount] of catEntries.slice(0, 8)) {
      if (y > H - 140) break;
      const cat = catMap.get(catId);
      y += 48;
      ctx.strokeStyle = '#E5E5EA';
      ctx.beginPath();
      ctx.moveTo(PAD, y - 32);
      ctx.lineTo(W - PAD, y - 32);
      ctx.stroke();

      ctx.fillStyle = '#000000';
      ctx.font = `500 22px ${FONT}`;
      drawTextAligned(
        ctx,
        cat ? (isAr ? cat.nameAr : cat.nameEn) : catId,
        PAD + 8,
        y,
        'start'
      );

      ctx.fillStyle = '#3C3C43';
      ctx.font = `600 22px ${FONT}`;
      drawTextAligned(ctx, fmtAmt(amount), PAD + 8, y, 'end');
    }
  }

  // --- PAGE 2+: Full Ledger Transactions ---
  const sortedTxs = [...data.transactions].sort((a, b) =>
    b.dateISO === a.dateISO ? b.createdAt.localeCompare(a.createdAt) : b.dateISO.localeCompare(a.dateISO)
  );

  if (sortedTxs.length > 0) {
    ctx = createPageCanvas();
    y = PAD + 26;
    ctx.fillStyle = '#000000';
    ctx.font = `700 30px ${FONT}`;
    drawTextAligned(ctx, isAr ? 'سجل المعاملات التفصيلي' : 'Detailed Transactions Ledger', PAD, y, 'start');
    y += 38;

    for (const tx of sortedTxs) {
      if (y > H - 120) {
        ctx = createPageCanvas();
        y = PAD + 30;
        ctx.fillStyle = '#6E6E73';
        ctx.font = `600 22px ${FONT}`;
        drawTextAligned(
          ctx,
          isAr ? 'تابع سجل المعاملات' : 'Transactions Ledger (Continued)',
          PAD,
          y,
          'start'
        );
        y += 32;
      }

      y += 62;
      ctx.strokeStyle = '#E5E5EA';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(PAD, y - 42);
      ctx.lineTo(W - PAD, y - 42);
      ctx.stroke();

      const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
      const acc = accMap.get(tx.accountId);
      const title =
        tx.merchant ||
        (cat ? (isAr ? cat.nameAr : cat.nameEn) : tx.type);
      const sub = `${tx.dateISO}  ·  ${acc ? (isAr ? acc.name : acc.nameEn) : ''}${tx.note ? `  ·  ${tx.note}` : ''}`;

      ctx.fillStyle = '#000000';
      ctx.font = `600 22px ${FONT}`;
      drawTextAligned(ctx, title.slice(0, 48), PAD + 4, y - 10, 'start');

      ctx.fillStyle = '#6E6E73';
      ctx.font = `400 18px ${FONT}`;
      drawTextAligned(ctx, sub.slice(0, 74), PAD + 4, y + 18, 'start');

      const signed =
        tx.type === 'expense'
          ? -tx.amount
          : tx.type === 'income' || tx.type === 'refund'
            ? tx.amount
            : tx.amount;
      ctx.fillStyle =
        tx.type === 'expense'
          ? '#FF3B30'
          : tx.type === 'income' || tx.type === 'refund'
            ? '#34C759'
            : tx.type === 'adjustment'
              ? '#FF9500'
              : '#007AFF';
      ctx.font = `700 22px ${FONT}`;
      const prefix = tx.type === 'income' || tx.type === 'refund' ? '+' : '';
      drawTextAligned(ctx, `${prefix}${fmtAmt(signed, tx.currency)}`, PAD + 4, y, 'end');
    }
  }

  // Page footer on all pages
  canvases.forEach((canvas, index) => {
    const pCtx = canvas.getContext('2d')!;
    pCtx.fillStyle = '#8E8E93';
    pCtx.font = `400 18px ${FONT}`;
    pCtx.textAlign = 'center';
    pCtx.fillText(
      isAr
        ? `مصاريفك · صفحة ${index + 1} من ${canvases.length}`
        : `Masareefak · Page ${index + 1} of ${canvases.length}`,
      W / 2,
      H - 36
    );
  });

  const jpegPages = canvases.map((canvas) => {
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const base64 = dataUrl.split(',')[1];
    return {
      bytes: base64ToUint8Array(base64),
      width: canvas.width,
      height: canvas.height,
    };
  });

  const pdfBytes = buildPdfFromJpegPages(jpegPages);
  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const filename = `masareefak-report-${new Date().toISOString().slice(0, 10)}.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}
