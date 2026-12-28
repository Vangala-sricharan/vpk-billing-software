/// <reference path="../types/pdfkit-std-fonts.d.ts" />
import fs from 'node:fs';
import PDFDocument, * as pdfkitExports from 'pdfkit';
import Helvetica from 'pdfkit/standard-fonts/Helvetica';
import HelveticaBold from 'pdfkit/standard-fonts/HelveticaBold';
import type {
  DailyReportData,
  KhathaReportData,
  MonthlyReportData,
  WeeklyComparisonData,
} from '../controllers/reportController.ts';

const maybeRegisterStdFonts = (
  pdfkitExports as unknown as { registerStdFonts?: (...fontData: unknown[]) => void }
).registerStdFonts;
if (typeof maybeRegisterStdFonts === 'function') {
  maybeRegisterStdFonts(Helvetica, HelveticaBold);
}

const COLORS = {
  primary: '#166534',
  primaryLight: '#F0FDF4',
  accent: '#22C55E',
  accentMuted: '#CBD5CE',
  ink: '#17251C',
  muted: '#647067',
  border: '#D5E2D9',
  zebra: '#F6FAF7',
  white: '#FFFFFF',
  totalBg: '#EBF8EE',
  peakBg: '#DCFCE7',
  grid: '#E5EDE7',
};

const DEJAVU_REGULAR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const DEJAVU_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';

const HAS_UNICODE_FONT = fs.existsSync(DEJAVU_REGULAR) && fs.existsSync(DEJAVU_BOLD);

const numberFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactNumberFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function formatMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const prefix = HAS_UNICODE_FONT ? '₹' : 'Rs. ';
  return `${prefix}${numberFormatter.format(safe)}`;
}

function formatAxisMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const prefix = HAS_UNICODE_FONT ? '₹' : 'Rs.';
  if (safe >= 100000) return `${prefix}${(safe / 100000).toFixed(1)}L`;
  if (safe >= 1000) return `${prefix}${(safe / 1000).toFixed(safe >= 10000 ? 0 : 1)}k`;
  return `${prefix}${compactNumberFormatter.format(safe)}`;
}

function registerFonts(doc: PDFKit.PDFDocument): { regular: string; bold: string } {
  if (HAS_UNICODE_FONT) {
    doc.registerFont('VpkRegular', DEJAVU_REGULAR);
    doc.registerFont('VpkBold', DEJAVU_BOLD);
    return { regular: 'VpkRegular', bold: 'VpkBold' };
  }
  return { regular: 'Helvetica', bold: 'Helvetica-Bold' };
}

function collectPdfBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}

function drawHeaderBanner(
  doc: PDFKit.PDFDocument,
  fonts: { regular: string; bold: string },
  title: string,
  subtitle: string,
  metaRight: string
): number {
  const marginLeft = doc.page.margins.left;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const topY = doc.page.margins.top;

  doc.save();
  doc.roundedRect(marginLeft, topY, contentWidth, 62, 6).fill(COLORS.primary);
  doc.restore();

  doc
    .font(fonts.bold)
    .fontSize(16.5)
    .fillColor(COLORS.white)
    .text('VPK Billing Software', marginLeft + 16, topY + 13, { lineBreak: false });

  doc
    .font(fonts.regular)
    .fontSize(10)
    .fillColor('#DCFCE7')
    .text(title, marginLeft + 16, topY + 36, { lineBreak: false });

  doc
    .font(fonts.bold)
    .fontSize(11)
    .fillColor(COLORS.white)
    .text(subtitle, marginLeft + 16, topY + 15, {
      width: contentWidth - 32,
      align: 'right',
      lineBreak: false,
    });

  doc
    .font(fonts.regular)
    .fontSize(8.2)
    .fillColor('#BBF7D0')
    .text(metaRight, marginLeft + 16, topY + 37, {
      width: contentWidth - 32,
      align: 'right',
      lineBreak: false,
    });

  return topY + 76;
}

function drawSummaryGrid(
  doc: PDFKit.PDFDocument,
  fonts: { regular: string; bold: string },
  startY: number,
  cards: { label: string; value: string; sub?: string; highlight?: boolean }[],
  height = 46
): number {
  const marginLeft = doc.page.margins.left;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const gap = 7;
  const cols = cards.length;
  const cardWidth = (contentWidth - gap * (cols - 1)) / cols;

  cards.forEach((card, index) => {
    const x = marginLeft + index * (cardWidth + gap);
    doc.save();
    doc
      .roundedRect(x, startY, cardWidth, height, 5)
      .fillAndStroke(
        card.highlight ? COLORS.primaryLight : COLORS.white,
        card.highlight ? '#BBF7D0' : COLORS.border
      );
    doc.restore();

    doc
      .font(fonts.regular)
      .fontSize(7.2)
      .fillColor(COLORS.muted)
      .text(card.label, x + 7, startY + 8, { width: cardWidth - 14, lineBreak: false });

    doc
      .font(fonts.bold)
      .fontSize(cols >= 7 ? 8.8 : cols >= 5 ? 9.5 : 10.5)
      .fillColor(card.highlight ? COLORS.primary : COLORS.ink)
      .text(card.value, x + 7, startY + 22, { width: cardWidth - 14, lineBreak: false });

    if (card.sub) {
      doc
        .font(fonts.regular)
        .fontSize(6.6)
        .fillColor(COLORS.muted)
        .text(card.sub, x + 7, startY + 35, { width: cardWidth - 14, lineBreak: false });
    }
  });

  return startY + height + 12;
}

interface BarDatum {
  label: string;
  value: number;
  highlight?: boolean;
  muted?: boolean;
}

function drawVerticalBarChart(
  doc: PDFKit.PDFDocument,
  fonts: { regular: string; bold: string },
  options: {
    x: number;
    y: number;
    width: number;
    height: number;
    title: string;
    subtitle?: string;
    data: BarDatum[];
    showValueAboveActive?: boolean;
    labelFontSize?: number;
  }
): number {
  const { x, y, width, height, title, subtitle, data, showValueAboveActive = false } = options;

  doc.save();
  doc.roundedRect(x, y, width, height, 6).fillAndStroke(COLORS.white, COLORS.border);
  doc.restore();

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(COLORS.ink)
    .text(title, x + 12, y + 10, { lineBreak: false });

  if (subtitle) {
    doc
      .font(fonts.regular)
      .fontSize(7.5)
      .fillColor(COLORS.muted)
      .text(subtitle, x + 12, y + 11, {
        width: width - 24,
        align: 'right',
        lineBreak: false,
      });
  }

  const axisLeft = x + 52;
  const plotRight = x + width - 14;
  const plotTop = y + 34;
  const plotBottom = y + height - 24;
  const plotWidth = Math.max(40, plotRight - axisLeft);
  const plotHeight = Math.max(40, plotBottom - plotTop);

  const rawMax = data.reduce((m, item) => (item.value > m ? item.value : m), 0);
  const yMax = rawMax > 0 ? rawMax * 1.18 : 100;

  // Horizontal gridlines & y-axis tick labels
  const tickCount = 4;
  for (let i = 0; i <= tickCount; i++) {
    const ratio = i / tickCount;
    const tickY = plotBottom - ratio * plotHeight;
    const tickValue = ratio * yMax;

    doc.save();
    doc
      .moveTo(axisLeft, tickY)
      .lineTo(plotRight, tickY)
      .strokeColor(i === 0 ? COLORS.border : COLORS.grid)
      .lineWidth(i === 0 ? 0.8 : 0.5)
      .stroke();
    doc.restore();

    doc
      .font(fonts.regular)
      .fontSize(6.6)
      .fillColor(COLORS.muted)
      .text(formatAxisMoney(tickValue), x + 6, tickY - 3.5, {
        width: axisLeft - x - 11,
        align: 'right',
        lineBreak: false,
      });
  }

  const count = data.length;
  if (count > 0) {
    const slotWidth = plotWidth / count;
    const barGap = count >= 28 ? 2 : count >= 12 ? 6 : 10;
    const barWidth = Math.max(3, slotWidth - barGap);
    const labelFontSize = options.labelFontSize ?? (count >= 28 ? 5.8 : 6.8);

    data.forEach((item, index) => {
      const slotX = axisLeft + index * slotWidth;
      const barX = slotX + (slotWidth - barWidth) / 2;

      if (item.value > 0) {
        const barH = Math.max(2, (item.value / yMax) * plotHeight);
        const barY = plotBottom - barH;
        const fill = item.highlight ? COLORS.primary : COLORS.accent;
        doc.save();
        doc.roundedRect(barX, barY, barWidth, barH, Math.min(2.5, barWidth / 2)).fill(fill);
        doc.restore();

        if (showValueAboveActive && barY > plotTop + 8) {
          doc
            .font(item.highlight ? fonts.bold : fonts.regular)
            .fontSize(5.8)
            .fillColor(item.highlight ? COLORS.primary : COLORS.muted)
            .text(formatAxisMoney(item.value), slotX - 4, barY - 8.5, {
              width: slotWidth + 8,
              align: 'center',
              lineBreak: false,
            });
        }
      } else {
        // Zero-sales indicator tick on baseline
        doc.save();
        doc
          .rect(barX, plotBottom - 1.5, barWidth, 1.5)
          .fill(item.muted ? '#EEF3EF' : COLORS.accentMuted);
        doc.restore();
      }

      doc
        .font(item.highlight ? fonts.bold : fonts.regular)
        .fontSize(labelFontSize)
        .fillColor(item.highlight ? COLORS.primary : COLORS.muted)
        .text(item.label, slotX - 2, plotBottom + 5, {
          width: slotWidth + 4,
          align: 'center',
          lineBreak: false,
        });
    });
  }

  // Subtle legend in bottom-left corner
  const legendY = y + height - 10;
  doc.save();
  doc.rect(axisLeft, legendY, 6, 5).fill(COLORS.primary);
  doc.rect(axisLeft + 60, legendY, 6, 5).fill(COLORS.accent);
  doc.restore();
  doc
    .font(fonts.regular)
    .fontSize(6.1)
    .fillColor(COLORS.muted)
    .text('Peak / Highest', axisLeft + 9, legendY - 0.5, { lineBreak: false });
  doc
    .font(fonts.regular)
    .fontSize(6.1)
    .fillColor(COLORS.muted)
    .text('Active sales', axisLeft + 69, legendY - 0.5, { lineBreak: false });

  return y + height + 12;
}

interface TableColumn {
  label: string;
  width: number;
  align?: 'left' | 'right' | 'center';
}

function drawTableHeader(
  doc: PDFKit.PDFDocument,
  fonts: { regular: string; bold: string },
  y: number,
  columns: TableColumn[],
  rowHeight = 22
): number {
  const startX = doc.page.margins.left;
  const totalWidth = columns.reduce((sum, col) => sum + col.width, 0);

  doc.save();
  doc.rect(startX, y, totalWidth, rowHeight).fill(COLORS.primary);
  doc.restore();

  let x = startX;
  columns.forEach((col) => {
    doc
      .font(fonts.bold)
      .fontSize(7.6)
      .fillColor(COLORS.white)
      .text(col.label, x + 5, y + (rowHeight - 8) / 2, {
        width: col.width - 10,
        align: col.align || 'left',
        lineBreak: false,
      });
    x += col.width;
  });

  return y + rowHeight;
}

function drawTableRow(
  doc: PDFKit.PDFDocument,
  fonts: { regular: string; bold: string },
  y: number,
  columns: TableColumn[],
  values: string[],
  options: {
    shaded?: boolean;
    bold?: boolean;
    bgColor?: string;
    textColor?: string;
    rowHeight?: number;
    fontSize?: number;
  } = {}
): number {
  const startX = doc.page.margins.left;
  const totalWidth = columns.reduce((sum, col) => sum + col.width, 0);
  const rowHeight = options.rowHeight ?? 20;

  const fillBg = options.bgColor || (options.shaded ? COLORS.zebra : COLORS.white);
  doc.save();
  doc.rect(startX, y, totalWidth, rowHeight).fill(fillBg);
  doc
    .moveTo(startX, y + rowHeight)
    .lineTo(startX + totalWidth, y + rowHeight)
    .strokeColor(COLORS.border)
    .lineWidth(0.45)
    .stroke();
  doc.restore();

  const fontSize = options.fontSize ?? (options.bold ? 7.6 : 7.4);
  let x = startX;
  columns.forEach((col, i) => {
    doc
      .font(options.bold ? fonts.bold : fonts.regular)
      .fontSize(fontSize)
      .fillColor(options.textColor || COLORS.ink)
      .text(values[i] ?? '', x + 5, y + (rowHeight - fontSize) / 2 - 0.5, {
        width: col.width - 10,
        align: col.align || 'left',
        lineBreak: false,
        ellipsis: true,
      });
    x += col.width;
  });

  return y + rowHeight;
}

function attachFooters(
  doc: PDFKit.PDFDocument,
  fonts: { regular: string; bold: string },
  generatedLabel: string,
  leftNote: string
): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const marginLeft = doc.page.margins.left;
    const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const footerY = doc.page.height - doc.page.margins.bottom + 8;

    doc.save();
    doc
      .moveTo(marginLeft, footerY - 5)
      .lineTo(marginLeft + contentWidth, footerY - 5)
      .strokeColor(COLORS.border)
      .lineWidth(0.5)
      .stroke();
    doc.restore();

    doc
      .font(fonts.regular)
      .fontSize(7.2)
      .fillColor(COLORS.muted)
      .text(`${leftNote}  ·  Generated ${generatedLabel}`, marginLeft, footerY, {
        width: contentWidth - 90,
        lineBreak: false,
      });

    doc
      .font(fonts.regular)
      .fontSize(7.2)
      .fillColor(COLORS.muted)
      .text(`Page ${i - range.start + 1} of ${range.count}`, marginLeft + contentWidth - 90, footerY, {
        width: 90,
        align: 'right',
        lineBreak: false,
      });
  }
}

export async function generateDailyReportPdf(report: DailyReportData): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margins: { top: 32, bottom: 38, left: 32, right: 32 },
    bufferPages: true,
    info: {
      Title: `VPK Billing Daily Sales Report - ${report.date}`,
      Author: 'VPK Billing Software',
    },
  });

  const bufferPromise = collectPdfBuffer(doc);
  const fonts = registerFonts(doc);
  const marginLeft = doc.page.margins.left;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const maxBodyY = doc.page.height - doc.page.margins.bottom - 20;

  let y = drawHeaderBanner(
    doc,
    fonts,
    'Daily Sales Report',
    report.displayDate,
    `Date: ${report.date}  ·  ${report.timeZone}`
  );

  y = drawSummaryGrid(doc, fonts, y, [
    { label: 'Total Sales', value: formatMoney(report.summary.totalSales), highlight: true },
    { label: 'Cash Total', value: formatMoney(report.summary.cashCollection) },
    { label: 'UPI Total', value: formatMoney(report.summary.upiCollection) },
    { label: 'Unspecified', value: formatMoney(report.summary.unspecifiedCollection) },
    { label: 'Khatha Total', value: formatMoney(report.summary.khathaCollection) },
    { label: 'Total Bills', value: String(report.summary.totalBills) },
    { label: 'Total Items', value: String(report.summary.totalItems) },
  ]);

  // Hot-Selling Time highlight strip
  doc.save();
  doc
    .roundedRect(marginLeft, y, contentWidth, 34, 5)
    .fillAndStroke(COLORS.primaryLight, '#BBF7D0');
  doc.restore();

  doc
    .font(fonts.bold)
    .fontSize(8.2)
    .fillColor(COLORS.primary)
    .text('HOT-SELLING TIME SLOT', marginLeft + 12, y + 7, { lineBreak: false });

  const peakText = report.hotSellingTime
    ? `${report.hotSellingTime.label}   ·   ${formatMoney(report.hotSellingTime.totalSales)}   ·   ${report.hotSellingTime.billCount} ${report.hotSellingTime.billCount === 1 ? 'bill' : 'bills'}`
    : 'No sales recorded for this date';

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(COLORS.ink)
    .text(peakText, marginLeft + 12, y + 18, { lineBreak: false });

  doc
    .font(fonts.regular)
    .fontSize(7.5)
    .fillColor(COLORS.muted)
    .text(
      `Avg bill value: ${formatMoney(report.summary.averageBillValue)}  ·  Grouped by server timestamp (${report.timeZone})`,
      marginLeft + 12,
      y + 13,
      { width: contentWidth - 24, align: 'right', lineBreak: false }
    );

  y += 44;

  // Hot-Selling Time chart + 12-slot table side by side cleanly on Page 1
  const chartWidth = Math.round(contentWidth * 0.56);
  const tableWidth = contentWidth - chartWidth - 12;
  const sectionStartY = y;

  drawVerticalBarChart(doc, fonts, {
    x: marginLeft,
    y: sectionStartY,
    width: chartWidth,
    height: 248,
    title: 'Hot-Selling Time Chart (All 12 Slots)',
    subtitle: report.timeZone,
    showValueAboveActive: true,
    data: report.timeSlots.map((slot) => ({
      label: slot.shortLabel,
      value: slot.totalSales,
      highlight: slot.isPeak,
    })),
  });

  // Compact 12-slot table on the right
  const slotTableX = marginLeft + chartWidth + 12;
  const slotColumns: TableColumn[] = [
    { label: 'Time Slot', width: tableWidth - 150, align: 'left' },
    { label: 'Bills', width: 36, align: 'right' },
    { label: 'Sales', width: 74, align: 'right' },
    { label: 'Share', width: 40, align: 'right' },
  ];

  // Header bar for 12-slot table
  doc.save();
  doc.rect(slotTableX, sectionStartY, tableWidth, 21).fill(COLORS.primary);
  doc.restore();
  let sx = slotTableX;
  slotColumns.forEach((col) => {
    doc
      .font(fonts.bold)
      .fontSize(7.2)
      .fillColor(COLORS.white)
      .text(col.label, sx + 4, sectionStartY + 6.5, {
        width: col.width - 8,
        align: col.align || 'left',
        lineBreak: false,
      });
    sx += col.width;
  });

  let sy = sectionStartY + 21;
  const slotRowH = 18.9;
  report.timeSlots.forEach((slot, idx) => {
    const bg = slot.isPeak ? COLORS.peakBg : idx % 2 === 1 ? COLORS.zebra : COLORS.white;
    doc.save();
    doc.rect(slotTableX, sy, tableWidth, slotRowH).fill(bg);
    doc
      .moveTo(slotTableX, sy + slotRowH)
      .lineTo(slotTableX + tableWidth, sy + slotRowH)
      .strokeColor(COLORS.border)
      .lineWidth(0.4)
      .stroke();
    doc.restore();

    const vals = [
      slot.isPeak ? `${slot.label} (Peak)` : slot.label,
      String(slot.billCount),
      formatMoney(slot.totalSales),
      `${slot.sharePercent.toFixed(0)}%`,
    ];
    let cx = slotTableX;
    slotColumns.forEach((col, cIdx) => {
      doc
        .font(slot.isPeak ? fonts.bold : fonts.regular)
        .fontSize(6.9)
        .fillColor(slot.isPeak ? COLORS.primary : COLORS.ink)
        .text(vals[cIdx], cx + 4, sy + 5.5, {
          width: col.width - 8,
          align: col.align || 'left',
          lineBreak: false,
          ellipsis: true,
        });
      cx += col.width;
    });
    sy += slotRowH;
  });

  // Page 2+: Full Daily Bill Details table
  doc.addPage();
  y = doc.page.margins.top;

  doc
    .font(fonts.bold)
    .fontSize(11)
    .fillColor(COLORS.ink)
    .text(`Daily Bill Details — ${report.displayDate}`, marginLeft, y, { lineBreak: false });
  doc
    .font(fonts.regular)
    .fontSize(8.2)
    .fillColor(COLORS.muted)
    .text(`${report.summary.totalBills} ${report.summary.totalBills === 1 ? 'bill' : 'bills'}  ·  Total: ${formatMoney(report.summary.totalSales)}`, marginLeft, y + 2, {
      width: contentWidth,
      align: 'right',
      lineBreak: false,
    });
  y += 20;

  const billColumns: TableColumn[] = [
    { label: 'Bill #', width: 54, align: 'left' },
    { label: 'Time (IST)', width: 70, align: 'left' },
    { label: 'Items', width: 46, align: 'right' },
    { label: 'Total Amount', width: 92, align: 'right' },
    { label: 'Cash', width: 88, align: 'right' },
    { label: 'UPI', width: 88, align: 'right' },
    { label: 'Unspecified', width: 88, align: 'right' },
    { label: 'Khatha', width: 88, align: 'right' },
    { label: 'Customer / Notes', width: contentWidth - 614, align: 'left' },
  ];

  y = drawTableHeader(doc, fonts, y, billColumns, 22);

  if (report.bills.length === 0) {
    doc
      .font(fonts.regular)
      .fontSize(9.5)
      .fillColor(COLORS.muted)
      .text('No bills recorded for this date.', marginLeft, y + 20, {
        width: contentWidth,
        align: 'center',
      });
  } else {
    report.bills.forEach((bill, index) => {
      if (y + 20 > maxBodyY) {
        doc.addPage();
        y = doc.page.margins.top;
        y = drawTableHeader(doc, fonts, y, billColumns, 22);
      }

      const cashAmt = bill.payments.cash.enabled ? bill.payments.cash.amount : 0;
      const upiAmt = bill.payments.upi.enabled ? bill.payments.upi.amount : 0;
      const khathaAmt = bill.payments.khatha.enabled ? bill.payments.khatha.amount : 0;
      const isUnspecified = cashAmt <= 0 && upiAmt <= 0 && khathaAmt <= 0;
      const unspecAmt = isUnspecified ? bill.totalAmount : 0;

      y = drawTableRow(
        doc,
        fonts,
        y,
        billColumns,
        [
          `#${bill.billNumber}`,
          bill.displayTime,
          String(bill.itemCount),
          formatMoney(bill.totalAmount),
          cashAmt > 0 ? formatMoney(cashAmt) : '—',
          upiAmt > 0 ? formatMoney(upiAmt) : '—',
          unspecAmt > 0 ? formatMoney(unspecAmt) : '—',
          khathaAmt > 0 ? formatMoney(khathaAmt) : '—',
          bill.khathaCustomerName || bill.notes || (isUnspecified ? 'Not Recorded' : '—'),
        ],
        { shaded: index % 2 === 1, rowHeight: 20 }
      );
    });

    if (y + 24 > maxBodyY) {
      doc.addPage();
      y = doc.page.margins.top;
      y = drawTableHeader(doc, fonts, y, billColumns, 22);
    }

    drawTableRow(
      doc,
      fonts,
      y,
      billColumns,
      [
        'Totals',
        `${report.summary.totalBills} bills`,
        String(report.summary.totalItems),
        formatMoney(report.summary.totalSales),
        formatMoney(report.summary.cashCollection),
        formatMoney(report.summary.upiCollection),
        formatMoney(report.summary.unspecifiedCollection),
        formatMoney(report.summary.khathaCollection),
        report.hotSellingTime ? `Peak: ${report.hotSellingTime.label}` : '',
      ],
      { bold: true, bgColor: COLORS.totalBg, textColor: COLORS.primary, rowHeight: 24 }
    );
  }

  attachFooters(
    doc,
    fonts,
    report.generatedLabel,
    `VPK Billing Software · Daily Total: ${formatMoney(report.summary.totalSales)}`
  );

  doc.end();
  return bufferPromise;
}

export async function generateMonthlyReportPdf(report: MonthlyReportData): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'portrait',
    margins: { top: 32, bottom: 38, left: 32, right: 32 },
    bufferPages: true,
    info: {
      Title: `VPK Billing Monthly Sales Report - ${report.month}`,
      Author: 'VPK Billing Software',
    },
  });

  const bufferPromise = collectPdfBuffer(doc);
  const fonts = registerFonts(doc);
  const marginLeft = doc.page.margins.left;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const maxBodyY = doc.page.height - doc.page.margins.bottom - 20;

  const periodNote = report.isCurrentMonth
    ? `${report.startDate} to ${report.effectiveEndDate} (through today)`
    : `${report.startDate} to ${report.endDate} (${report.daysInMonth} days)`;

  let y = drawHeaderBanner(
    doc,
    fonts,
    'Monthly Sales Report',
    report.displayMonth,
    `${periodNote}  ·  ${report.timeZone}`
  );

  y = drawSummaryGrid(doc, fonts, y, [
    { label: 'Total Sales', value: formatMoney(report.summary.totalSales), highlight: true },
    { label: 'Cash Total', value: formatMoney(report.summary.cashCollection) },
    { label: 'UPI Total', value: formatMoney(report.summary.upiCollection) },
    { label: 'Unspecified', value: formatMoney(report.summary.unspecifiedCollection) },
  ]);

  y = drawSummaryGrid(doc, fonts, y - 4, [
    { label: 'Khatha Total', value: formatMoney(report.summary.khathaCollection) },
    { label: 'Total Bills', value: String(report.summary.totalBills) },
    { label: 'Total Items', value: String(report.summary.totalItems) },
    {
      label: 'Avg Daily Sales',
      value: formatMoney(report.summary.averageDailySales),
      sub: `${report.summary.elapsedDays} ${report.summary.elapsedDays === 1 ? 'day' : 'days'} elapsed`,
    },
  ], 50);

  // Hot-Selling Days Highlight Cards (Highest-Selling Date vs Highest-Performing Weekday)
  const cardGap = 10;
  const insightW = (contentWidth - cardGap) / 2;

  doc.save();
  doc.roundedRect(marginLeft, y, insightW, 48, 5).fillAndStroke(COLORS.primaryLight, '#BBF7D0');
  doc.roundedRect(marginLeft + insightW + cardGap, y, insightW, 48, 5).fillAndStroke(COLORS.primaryLight, '#BBF7D0');
  doc.restore();

  doc
    .font(fonts.bold)
    .fontSize(7)
    .fillColor(COLORS.primary)
    .text('HIGHEST-SELLING DATE', marginLeft + 10, y + 8, { lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(COLORS.ink)
    .text(
      report.hotSellingDate
        ? `${report.hotSellingDate.displayDate} (${report.hotSellingDate.weekdayName})`
        : 'No sales recorded',
      marginLeft + 10,
      y + 19,
      { width: insightW - 20, lineBreak: false, ellipsis: true }
    );
  doc
    .font(fonts.regular)
    .fontSize(7.6)
    .fillColor(COLORS.muted)
    .text(
      report.hotSellingDate
        ? `${formatMoney(report.hotSellingDate.totalSales)}  ·  ${report.hotSellingDate.totalBills} ${report.hotSellingDate.totalBills === 1 ? 'bill' : 'bills'}`
        : '—',
      marginLeft + 10,
      y + 33,
      { lineBreak: false }
    );

  const wkX = marginLeft + insightW + cardGap;
  doc
    .font(fonts.bold)
    .fontSize(7)
    .fillColor(COLORS.primary)
    .text('HIGHEST-PERFORMING WEEKDAY', wkX + 10, y + 8, { lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(COLORS.ink)
    .text(
      report.hotSellingWeekday ? report.hotSellingWeekday.weekdayName : 'No sales recorded',
      wkX + 10,
      y + 19,
      { width: insightW - 20, lineBreak: false }
    );
  doc
    .font(fonts.regular)
    .fontSize(7.6)
    .fillColor(COLORS.muted)
    .text(
      report.hotSellingWeekday
        ? `${formatMoney(report.hotSellingWeekday.totalSales)} combined  ·  ${report.hotSellingWeekday.totalBills} bills`
        : '—',
      wkX + 10,
      y + 33,
      { lineBreak: false }
    );

  y += 58;

  // Daily Sales Bar Chart covering EVERY calendar date 1..daysInMonth
  y = drawVerticalBarChart(doc, fonts, {
    x: marginLeft,
    y,
    width: contentWidth,
    height: 196,
    title: `Daily Sales Chart — All ${report.daysInMonth} Calendar Dates`,
    subtitle: report.displayMonth,
    labelFontSize: 5.6,
    data: report.dailyBreakdown.map((day) => ({
      label: String(day.dayNumber),
      value: day.totalSales,
      highlight: day.isHighestDate,
      muted: day.isFutureDate,
    })),
  });

  // Weekday Performance Table (Monday–Sunday)
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(COLORS.ink)
    .text('Weekday Performance (Combined Sales, Monday – Sunday)', marginLeft, y, {
      lineBreak: false,
    });
  y += 14;

  const weekdayColumns: TableColumn[] = [
    { label: 'Weekday', width: 150, align: 'left' },
    { label: 'Days Counted', width: 82, align: 'right' },
    { label: 'Bills', width: 66, align: 'right' },
    { label: 'Combined Sales', width: 130, align: 'right' },
    { label: 'Status', width: contentWidth - 428, align: 'right' },
  ];

  y = drawTableHeader(doc, fonts, y, weekdayColumns, 20);
  report.weekdayBreakdown.forEach((wk, idx) => {
    y = drawTableRow(
      doc,
      fonts,
      y,
      weekdayColumns,
      [
        wk.weekdayName,
        String(wk.occurrenceCount),
        String(wk.totalBills),
        formatMoney(wk.totalSales),
        wk.isTopWeekday ? 'Top Weekday' : '—',
      ],
      {
        shaded: idx % 2 === 1,
        bold: wk.isTopWeekday,
        bgColor: wk.isTopWeekday ? COLORS.peakBg : undefined,
        textColor: wk.isTopWeekday ? COLORS.primary : COLORS.ink,
        rowHeight: 19,
      }
    );
  });

  // Previous-month comparison note at bottom of Page 1
  y += 10;
  const compText =
    report.comparison.previousTotalSales > 0
      ? `vs ${report.comparison.previousDisplayMonth}: ${formatMoney(report.comparison.previousTotalSales)} (${report.comparison.salesDelta >= 0 ? '+' : ''}${formatMoney(report.comparison.salesDelta)}, ${report.comparison.salesDeltaPercent !== null ? `${report.comparison.salesDeltaPercent >= 0 ? '+' : ''}${report.comparison.salesDeltaPercent}%` : '—'})`
      : `vs ${report.comparison.previousDisplayMonth}: No bills recorded in previous month.`;
  doc
    .font(fonts.regular)
    .fontSize(7.6)
    .fillColor(COLORS.muted)
    .text(compText, marginLeft, y, { lineBreak: false });

  // Page 2+: Complete Calendar Date Table (all 28/29/30/31 dates including zero-sales dates)
  doc.addPage();
  y = doc.page.margins.top;

  doc
    .font(fonts.bold)
    .fontSize(11)
    .fillColor(COLORS.ink)
    .text(`Complete Calendar Breakdown — ${report.displayMonth}`, marginLeft, y, {
      lineBreak: false,
    });
  doc
    .font(fonts.regular)
    .fontSize(7.8)
    .fillColor(COLORS.muted)
    .text(`All ${report.daysInMonth} dates (${report.startDate} to ${report.endDate})`, marginLeft, y + 2, {
      width: contentWidth,
      align: 'right',
      lineBreak: false,
    });
  y += 18;

  const dailyColumns: TableColumn[] = [
    { label: 'Date', width: 92, align: 'left' },
    { label: 'Day', width: 42, align: 'left' },
    { label: 'Bills', width: 36, align: 'right' },
    { label: 'Cash', width: 72, align: 'right' },
    { label: 'UPI', width: 72, align: 'right' },
    { label: 'Unspec.', width: 68, align: 'right' },
    { label: 'Khatha', width: 68, align: 'right' },
    { label: 'Total Sales', width: contentWidth - 450, align: 'right' },
  ];

  y = drawTableHeader(doc, fonts, y, dailyColumns, 21);

  report.dailyBreakdown.forEach((day, index) => {
    if (y + 18.5 > maxBodyY) {
      doc.addPage();
      y = doc.page.margins.top;
      y = drawTableHeader(doc, fonts, y, dailyColumns, 21);
    }

    const rowLabel = day.isHighestDate
      ? `${day.shortLabel} (Top)`
      : day.isFutureDate
        ? `${day.shortLabel} *`
        : day.shortLabel;

    y = drawTableRow(
      doc,
      fonts,
      y,
      dailyColumns,
      [
        rowLabel,
        day.weekdayShort,
        String(day.totalBills),
        formatMoney(day.cashCollection),
        formatMoney(day.upiCollection),
        formatMoney(day.unspecifiedCollection),
        formatMoney(day.khathaCollection),
        formatMoney(day.totalSales),
      ],
      {
        shaded: index % 2 === 1,
        bold: day.isHighestDate,
        bgColor: day.isHighestDate ? COLORS.peakBg : undefined,
        textColor: day.isHighestDate ? COLORS.primary : day.isFutureDate ? COLORS.muted : COLORS.ink,
        rowHeight: 18.5,
        fontSize: 7,
      }
    );
  });

  if (y + 24 > maxBodyY) {
    doc.addPage();
    y = doc.page.margins.top;
    y = drawTableHeader(doc, fonts, y, dailyColumns, 21);
  }

  drawTableRow(
    doc,
    fonts,
    y,
    dailyColumns,
    [
      'Monthly Totals',
      `${report.daysInMonth}d`,
      String(report.summary.totalBills),
      formatMoney(report.summary.cashCollection),
      formatMoney(report.summary.upiCollection),
      formatMoney(report.summary.unspecifiedCollection),
      formatMoney(report.summary.khathaCollection),
      formatMoney(report.summary.totalSales),
    ],
    { bold: true, bgColor: COLORS.totalBg, textColor: COLORS.primary, rowHeight: 23, fontSize: 7.4 }
  );

  if (report.isCurrentMonth) {
    y += 28;
    doc
      .font(fonts.regular)
      .fontSize(6.9)
      .fillColor(COLORS.muted)
      .text(
        `* Dates after ${report.effectiveEndDate} are upcoming in the current month and excluded from sales totals.`,
        marginLeft,
        y,
        { lineBreak: false }
      );
  }

  attachFooters(
    doc,
    fonts,
    report.generatedLabel,
    `VPK Billing Software · ${report.displayMonth} Total: ${formatMoney(report.summary.totalSales)}`
  );

  doc.end();
  return bufferPromise;
}

export async function generateKhathaReportPdf(report: KhathaReportData): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'portrait',
    margins: { top: 36, bottom: 42, left: 36, right: 36 },
    bufferPages: true,
    info: {
      Title: 'VPK Billing Khatha Credit Report',
      Author: 'VPK Billing Software',
    },
  });

  const bufferPromise = collectPdfBuffer(doc);
  const fonts = registerFonts(doc);

  let y = drawHeaderBanner(
    doc,
    fonts,
    'Khatha Recorded Credit Report',
    `${report.period.label} · ${report.period.displayRange}`,
    report.search ? `Customer filter: "${report.search}"` : 'All Customers'
  );

  y = drawSummaryGrid(doc, fonts, y, [
    { label: 'Total Khatha Amount', value: formatMoney(report.summary.totalRecorded), highlight: true },
    { label: 'Period Customers', value: String(report.summary.totalCustomers) },
    { label: 'Total Entries', value: String(report.summary.totalEntries) },
  ]);

  const marginLeft = doc.page.margins.left;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const maxBodyY = doc.page.height - doc.page.margins.bottom - 28;

  const entryColumns: TableColumn[] = [
    { label: 'Bill #', width: 58, align: 'left' },
    { label: 'Date', width: 132, align: 'left' },
    { label: 'Time', width: 82, align: 'left' },
    { label: 'Bill Total', width: 118, align: 'right' },
    { label: 'Khatha Amount', width: contentWidth - 390, align: 'right' },
  ];

  if (report.customers.length === 0) {
    doc
      .font(fonts.regular)
      .fontSize(9.5)
      .fillColor(COLORS.muted)
      .text('No Khatha credit entries found for the selected period.', marginLeft, y + 18, {
        width: contentWidth,
        align: 'center',
      });
  } else {
    for (const customer of report.customers) {
      if (y + 78 > maxBodyY) {
        doc.addPage();
        y = doc.page.margins.top;
      }

      doc.save();
      doc.roundedRect(marginLeft, y, contentWidth, 24, 4).fill(COLORS.primaryLight);
      doc.restore();

      doc
        .font(fonts.bold)
        .fontSize(9.5)
        .fillColor(COLORS.ink)
        .text(customer.customerName || 'Khatha (No customer name)', marginLeft + 10, y + 6.5, {
          width: contentWidth - 180,
          lineBreak: false,
          ellipsis: true,
        });

      doc
        .font(fonts.bold)
        .fontSize(9)
        .fillColor(COLORS.primary)
        .text(
          `${customer.entryCount} ${customer.entryCount === 1 ? 'bill' : 'bills'}  ·  ${formatMoney(customer.totalAmount)}`,
          marginLeft + contentWidth - 190,
          y + 7,
          { width: 180, align: 'right', lineBreak: false }
        );

      y += 28;
      y = drawTableHeader(doc, fonts, y, entryColumns, 21);

      customer.entries.forEach((entry, index) => {
        if (y + 21 > maxBodyY) {
          doc.addPage();
          y = doc.page.margins.top;
          y = drawTableHeader(doc, fonts, y, entryColumns, 21);
        }

        y = drawTableRow(
          doc,
          fonts,
          y,
          entryColumns,
          [
            `#${entry.billNumber}`,
            entry.displayDate,
            entry.displayTime || '—',
            formatMoney(entry.billTotalAmount),
            formatMoney(entry.amount),
          ],
          { shaded: index % 2 === 1, rowHeight: 20 }
        );
      });

      if (y + 24 > maxBodyY) {
        doc.addPage();
        y = doc.page.margins.top;
      }

      y = drawTableRow(
        doc,
        fonts,
        y,
        entryColumns,
        [
          'Subtotal',
          `${customer.entryCount} recorded ${customer.entryCount === 1 ? 'entry' : 'entries'}`,
          '',
          '',
          formatMoney(customer.totalAmount),
        ],
        { bold: true, bgColor: COLORS.totalBg, textColor: COLORS.primary, rowHeight: 21 }
      );

      y += 14;
    }

    if (y + 30 > maxBodyY) {
      doc.addPage();
      y = doc.page.margins.top;
    }

    drawTableRow(
      doc,
      fonts,
      y,
      entryColumns,
      [
        'Grand Total',
        `${report.summary.totalCustomers} customers · ${report.summary.totalEntries} entries`,
        '',
        '',
        formatMoney(report.summary.totalRecorded),
      ],
      { bold: true, bgColor: COLORS.primary, textColor: COLORS.white, rowHeight: 25 }
    );
  }

  attachFooters(
    doc,
    fonts,
    report.generatedLabel,
    `VPK Billing Software · Recorded Credit Total: ${formatMoney(report.summary.totalRecorded)}`
  );

  doc.end();
  return bufferPromise;
}

function formatSignedMoney(amount: number): string {
  const prefix = amount > 0 ? '+' : amount < 0 ? '-' : '';
  return `${prefix}${formatMoney(Math.abs(amount))}`;
}

function formatDeltaPct(pct: number | null): string {
  if (pct === null) return '—';
  return `${pct > 0 ? '+' : ''}${pct}%`;
}

export async function generateWeeklyComparisonPdf(
  report: WeeklyComparisonData
): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'portrait',
    margins: { top: 32, bottom: 38, left: 32, right: 32 },
    bufferPages: true,
    info: {
      Title: `VPK Billing Week-on-Week Sales Comparison - ${report.currentWeek.weekStart}`,
      Author: 'VPK Billing Software',
    },
  });

  const bufferPromise = collectPdfBuffer(doc);
  const fonts = registerFonts(doc);
  const marginLeft = doc.page.margins.left;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

  const periodNote = report.isIncompleteWeek
    ? `Same elapsed weekdays (${report.elapsedDays} days: Mon–${report.dailyComparison[report.elapsedDays - 1]?.weekdayShort || ''})`
    : `Full week comparison (Monday – Sunday)  ·  ${report.timeZone}`;

  let y = drawHeaderBanner(
    doc,
    fonts,
    'Week-on-Week Sales Comparison',
    report.currentWeek.displayRange,
    `vs ${report.previousWeek.displayRange}  ·  ${periodNote}`
  );

  y = drawSummaryGrid(
    doc,
    fonts,
    y,
    [
      {
        label: 'Selected Week Sales',
        value: formatMoney(report.currentWeek.totalSales),
        sub: report.currentWeek.displayRange,
        highlight: true,
      },
      {
        label: 'Previous Week Sales',
        value: formatMoney(report.previousWeek.totalSales),
        sub: report.previousWeek.displayRange,
      },
      {
        label: 'Sales Difference',
        value: formatSignedMoney(report.salesDelta),
        sub:
          report.salesDeltaPercent !== null
            ? `${formatDeltaPct(report.salesDeltaPercent)} vs prev week`
            : 'No prior sales for %',
      },
      {
        label: 'Bill Count Comparison',
        value: `${report.currentWeek.totalBills} vs ${report.previousWeek.totalBills}`,
        sub: `${report.billsDelta >= 0 ? '+' : ''}${report.billsDelta} bills`,
      },
    ],
    52
  );

  // Grouped comparison bar chart (Monday–Sunday)
  const chartH = 212;
  doc.save();
  doc.roundedRect(marginLeft, y, contentWidth, chartH, 6).fillAndStroke(COLORS.white, COLORS.border);
  doc.restore();

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(COLORS.ink)
    .text('Daily Sales Comparison (Monday – Sunday)', marginLeft + 12, y + 10, {
      lineBreak: false,
    });

  // Legend
  doc.save();
  doc.rect(marginLeft + contentWidth - 188, y + 11, 7, 6).fill(COLORS.primary);
  doc.rect(marginLeft + contentWidth - 98, y + 11, 7, 6).fill('#94A39B');
  doc.restore();
  doc
    .font(fonts.regular)
    .fontSize(6.8)
    .fillColor(COLORS.muted)
    .text('Selected Week', marginLeft + contentWidth - 178, y + 10.5, { lineBreak: false });
  doc
    .font(fonts.regular)
    .fontSize(6.8)
    .fillColor(COLORS.muted)
    .text('Previous Week', marginLeft + contentWidth - 88, y + 10.5, { lineBreak: false });

  const axisLeft = marginLeft + 52;
  const plotRight = marginLeft + contentWidth - 14;
  const plotTop = y + 34;
  const plotBottom = y + chartH - 28;
  const plotWidth = plotRight - axisLeft;
  const plotHeight = plotBottom - plotTop;

  const rawMax = report.dailyComparison.reduce(
    (m, d) => Math.max(m, d.currentSales, d.previousSales),
    0
  );
  const yMax = rawMax > 0 ? rawMax * 1.18 : 100;

  for (let i = 0; i <= 4; i++) {
    const ratio = i / 4;
    const tickY = plotBottom - ratio * plotHeight;
    doc.save();
    doc
      .moveTo(axisLeft, tickY)
      .lineTo(plotRight, tickY)
      .strokeColor(i === 0 ? COLORS.border : COLORS.grid)
      .lineWidth(i === 0 ? 0.8 : 0.5)
      .stroke();
    doc.restore();

    doc
      .font(fonts.regular)
      .fontSize(6.6)
      .fillColor(COLORS.muted)
      .text(formatAxisMoney(ratio * yMax), marginLeft + 6, tickY - 3.5, {
        width: axisLeft - marginLeft - 11,
        align: 'right',
        lineBreak: false,
      });
  }

  const slotW = plotWidth / 7;
  const barW = Math.max(10, Math.min(20, (slotW - 18) / 2));

  report.dailyComparison.forEach((day, idx) => {
    const centerX = axisLeft + idx * slotW + slotW / 2;
    const prevX = centerX - barW - 2;
    const curX = centerX + 2;

    if (day.previousSales > 0) {
      const h = Math.max(2, (day.previousSales / yMax) * plotHeight);
      doc.save();
      doc.roundedRect(prevX, plotBottom - h, barW, h, 2).fill('#94A39B');
      doc.restore();
    } else {
      doc.save();
      doc.rect(prevX, plotBottom - 1.5, barW, 1.5).fill('#E5EDE7');
      doc.restore();
    }

    if (day.currentSales > 0) {
      const h = Math.max(2, (day.currentSales / yMax) * plotHeight);
      doc.save();
      doc.roundedRect(curX, plotBottom - h, barW, h, 2).fill(COLORS.primary);
      doc.restore();
    } else {
      doc.save();
      doc
        .rect(curX, plotBottom - 1.5, barW, 1.5)
        .fill(day.includedInComparison ? '#CBD5CE' : '#EEF3EF');
      doc.restore();
    }

    doc
      .font(fonts.bold)
      .fontSize(7.2)
      .fillColor(day.includedInComparison ? COLORS.ink : '#94A39B')
      .text(day.weekdayShort, axisLeft + idx * slotW, plotBottom + 5, {
        width: slotW,
        align: 'center',
        lineBreak: false,
      });
    doc
      .font(fonts.regular)
      .fontSize(5.8)
      .fillColor(COLORS.muted)
      .text(day.currentShortDate, axisLeft + idx * slotW, plotBottom + 14.5, {
        width: slotW,
        align: 'center',
        lineBreak: false,
      });
  });

  y += chartH + 14;

  // Payment Breakdown Reconciliation Table
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(COLORS.ink)
    .text('Payment Breakdown Comparison', marginLeft, y, { lineBreak: false });
  y += 14;

  const payColumns: TableColumn[] = [
    { label: 'Payment Method', width: 145, align: 'left' },
    { label: 'Selected Week', width: 100, align: 'right' },
    { label: 'Previous Week', width: 100, align: 'right' },
    { label: 'Difference', width: 100, align: 'right' },
    { label: '% Change', width: contentWidth - 445, align: 'right' },
  ];

  y = drawTableHeader(doc, fonts, y, payColumns, 20);
  const paymentRows = [
    { label: 'Cash', m: report.paymentComparison.cash },
    { label: 'UPI', m: report.paymentComparison.upi },
    { label: 'Unspecified', m: report.paymentComparison.unspecified },
  ];
  if (
    report.paymentComparison.khatha.current > 0 ||
    report.paymentComparison.khatha.previous > 0
  ) {
    paymentRows.push({ label: 'Khatha', m: report.paymentComparison.khatha });
  }

  paymentRows.forEach((row, idx) => {
    y = drawTableRow(
      doc,
      fonts,
      y,
      payColumns,
      [
        row.label,
        formatMoney(row.m.current),
        formatMoney(row.m.previous),
        formatSignedMoney(row.m.delta),
        formatDeltaPct(row.m.deltaPercent),
      ],
      { shaded: idx % 2 === 1, rowHeight: 19 }
    );
  });

  y = drawTableRow(
    doc,
    fonts,
    y,
    payColumns,
    [
      'Total Sales (Reconciled)',
      formatMoney(report.currentWeek.totalSales),
      formatMoney(report.previousWeek.totalSales),
      formatSignedMoney(report.salesDelta),
      formatDeltaPct(report.salesDeltaPercent),
    ],
    { bold: true, bgColor: COLORS.totalBg, textColor: COLORS.primary, rowHeight: 22 }
  );

  y += 16;

  // Day-by-Day Monday–Sunday Table
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(COLORS.ink)
    .text('Day-by-Day Comparison (Monday – Sunday)', marginLeft, y, { lineBreak: false });
  y += 14;

  const dayColumns: TableColumn[] = [
    { label: 'Weekday', width: 78, align: 'left' },
    { label: 'Selected Date', width: 76, align: 'left' },
    { label: 'Bills', width: 34, align: 'right' },
    { label: 'Sales', width: 74, align: 'right' },
    { label: 'Previous Date', width: 76, align: 'left' },
    { label: 'Bills', width: 34, align: 'right' },
    { label: 'Sales', width: 74, align: 'right' },
    { label: 'Difference', width: contentWidth - 446, align: 'right' },
  ];

  y = drawTableHeader(doc, fonts, y, dayColumns, 20);
  report.dailyComparison.forEach((day, idx) => {
    const diff = Number((day.currentSales - day.previousSales).toFixed(2));
    y = drawTableRow(
      doc,
      fonts,
      y,
      dayColumns,
      [
        day.includedInComparison ? day.weekdayName : `${day.weekdayName} *`,
        day.currentShortDate,
        day.includedInComparison ? String(day.currentBills) : '—',
        day.includedInComparison ? formatMoney(day.currentSales) : '—',
        day.previousShortDate,
        day.includedInComparison ? String(day.previousBills) : '—',
        day.includedInComparison ? formatMoney(day.previousSales) : '—',
        day.includedInComparison ? formatSignedMoney(diff) : '—',
      ],
      {
        shaded: idx % 2 === 1,
        textColor: day.includedInComparison ? COLORS.ink : COLORS.muted,
        rowHeight: 19,
        fontSize: 7,
      }
    );
  });

  y = drawTableRow(
    doc,
    fonts,
    y,
    dayColumns,
    [
      'Totals',
      `${report.elapsedDays} days`,
      String(report.currentWeek.totalBills),
      formatMoney(report.currentWeek.totalSales),
      `${report.elapsedDays} days`,
      String(report.previousWeek.totalBills),
      formatMoney(report.previousWeek.totalSales),
      formatSignedMoney(report.salesDelta),
    ],
    { bold: true, bgColor: COLORS.totalBg, textColor: COLORS.primary, rowHeight: 22, fontSize: 7.2 }
  );

  if (report.isIncompleteWeek) {
    y += 8;
    doc
      .font(fonts.regular)
      .fontSize(6.9)
      .fillColor(COLORS.muted)
      .text(
        `* Remaining weekdays of the current incomplete week are excluded from both periods so comparisons stay apples-to-apples.`,
        marginLeft,
        y,
        { lineBreak: false }
      );
  }

  attachFooters(
    doc,
    fonts,
    report.generatedLabel,
    `VPK Billing Software · Week-on-Week Comparison (${report.currentWeek.weekStart})`
  );

  doc.end();
  return bufferPromise;
}
