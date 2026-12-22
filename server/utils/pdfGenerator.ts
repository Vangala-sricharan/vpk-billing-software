/// <reference path="../types/pdfkit-std-fonts.d.ts" />
import fs from 'node:fs';
import PDFDocument, * as pdfkitExports from 'pdfkit';
import Helvetica from 'pdfkit/standard-fonts/Helvetica';
import HelveticaBold from 'pdfkit/standard-fonts/HelveticaBold';
import type { BillDTO } from './serializers.ts';

const maybeRegisterStdFonts = (
  pdfkitExports as unknown as { registerStdFonts?: (...fontData: unknown[]) => void }
).registerStdFonts;
if (typeof maybeRegisterStdFonts === 'function') {
  maybeRegisterStdFonts(Helvetica, HelveticaBold);
}

export interface DailyReportData {
  date: string;
  displayDate: string;
  generatedAt: string;
  generatedLabel: string;
  summary: {
    totalSales: number;
    cashCollection: number;
    upiCollection: number;
    khathaCollection: number;
    totalBills: number;
    totalItems: number;
    averageBillValue: number;
  };
  bills: BillDTO[];
}

export interface MonthlyDailyBreakdownRow {
  businessDate: string;
  displayDate: string;
  shortLabel: string;
  totalSales: number;
  cashCollection: number;
  upiCollection: number;
  khathaCollection: number;
  totalBills: number;
  totalItems: number;
}

export interface MonthlyReportData {
  month: string;
  year: number;
  monthNumber: number;
  displayMonth: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  generatedLabel: string;
  summary: {
    totalSales: number;
    cashCollection: number;
    upiCollection: number;
    khathaCollection: number;
    totalBills: number;
    totalItems: number;
    activeDays: number;
    averageDailySales: number;
  };
  dailyBreakdown: MonthlyDailyBreakdownRow[];
}

export interface KhathaReportEntry {
  id: string;
  billNumber: number;
  businessDate: string;
  displayDate: string;
  customerName: string;
  amount: number;
  billTotalAmount: number;
}

export interface KhathaReportCustomer {
  customerKey: string;
  customerName: string;
  totalAmount: number;
  entryCount: number;
  lastDisplayDate: string;
  entries: KhathaReportEntry[];
}

export interface KhathaReportData {
  search: string;
  generatedAt: string;
  generatedLabel: string;
  summary: {
    totalRecorded: number;
    totalCustomers: number;
    totalEntries: number;
  };
  customers: KhathaReportCustomer[];
}

const COLORS = {
  primary: '#166534',
  primaryLight: '#F0FDF4',
  accent: '#22C55E',
  ink: '#17251C',
  muted: '#647067',
  border: '#D5E2D9',
  zebra: '#F6FAF7',
  white: '#FFFFFF',
  totalBg: '#EBF8EE',
};

const DEJAVU_REGULAR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const DEJAVU_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';

const HAS_UNICODE_FONT = fs.existsSync(DEJAVU_REGULAR) && fs.existsSync(DEJAVU_BOLD);

const numberFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const prefix = HAS_UNICODE_FONT ? '₹' : 'Rs. ';
  return `${prefix}${numberFormatter.format(safe)}`;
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

  // Primary green brand band
  doc.save();
  doc.roundedRect(marginLeft, topY, contentWidth, 64, 6).fill(COLORS.primary);
  doc.restore();

  doc
    .font(fonts.bold)
    .fontSize(17)
    .fillColor(COLORS.white)
    .text('VPK Billing Software', marginLeft + 18, topY + 14, { lineBreak: false });

  doc
    .font(fonts.regular)
    .fontSize(10.5)
    .fillColor('#DCFCE7')
    .text(title, marginLeft + 18, topY + 37, { lineBreak: false });

  doc
    .font(fonts.bold)
    .fontSize(11)
    .fillColor(COLORS.white)
    .text(subtitle, marginLeft + 18, topY + 17, {
      width: contentWidth - 36,
      align: 'right',
      lineBreak: false,
    });

  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor('#BBF7D0')
    .text(metaRight, marginLeft + 18, topY + 38, {
      width: contentWidth - 36,
      align: 'right',
      lineBreak: false,
    });

  return topY + 80;
}

function drawSummaryGrid(
  doc: PDFKit.PDFDocument,
  fonts: { regular: string; bold: string },
  startY: number,
  cards: { label: string; value: string; highlight?: boolean }[]
): number {
  const marginLeft = doc.page.margins.left;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const gap = 8;
  const cols = cards.length;
  const cardWidth = (contentWidth - gap * (cols - 1)) / cols;
  const cardHeight = 48;

  cards.forEach((card, index) => {
    const x = marginLeft + index * (cardWidth + gap);
    doc.save();
    doc
      .roundedRect(x, startY, cardWidth, cardHeight, 5)
      .fillAndStroke(card.highlight ? COLORS.primaryLight : COLORS.white, card.highlight ? '#BBF7D0' : COLORS.border);
    doc.restore();

    doc
      .font(fonts.regular)
      .fontSize(7.5)
      .fillColor(COLORS.muted)
      .text(card.label, x + 8, startY + 9, { width: cardWidth - 16, lineBreak: false });

    doc
      .font(fonts.bold)
      .fontSize(cols >= 6 ? 9.5 : 11)
      .fillColor(card.highlight ? COLORS.primary : COLORS.ink)
      .text(card.value, x + 8, startY + 24, { width: cardWidth - 16, lineBreak: false });
  });

  return startY + cardHeight + 16;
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
  rowHeight = 24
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
      .fontSize(8)
      .fillColor(COLORS.white)
      .text(col.label, x + 6, y + 7, {
        width: col.width - 12,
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
  options: { shaded?: boolean; bold?: boolean; bgColor?: string; textColor?: string; rowHeight?: number } = {}
): number {
  const startX = doc.page.margins.left;
  const totalWidth = columns.reduce((sum, col) => sum + col.width, 0);
  const rowHeight = options.rowHeight ?? 22;

  const fillBg = options.bgColor || (options.shaded ? COLORS.zebra : COLORS.white);
  doc.save();
  doc.rect(startX, y, totalWidth, rowHeight).fill(fillBg);
  doc
    .moveTo(startX, y + rowHeight)
    .lineTo(startX + totalWidth, y + rowHeight)
    .strokeColor(COLORS.border)
    .lineWidth(0.5)
    .stroke();
  doc.restore();

  let x = startX;
  columns.forEach((col, i) => {
    doc
      .font(options.bold ? fonts.bold : fonts.regular)
      .fontSize(options.bold ? 8 : 7.8)
      .fillColor(options.textColor || COLORS.ink)
      .text(values[i] ?? '', x + 6, y + 6.5, {
        width: col.width - 12,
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
      .fontSize(7.5)
      .fillColor(COLORS.muted)
      .text(`${leftNote}  ·  Generated ${generatedLabel}`, marginLeft, footerY, {
        width: contentWidth - 90,
        lineBreak: false,
      });

    doc
      .font(fonts.regular)
      .fontSize(7.5)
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
    margins: { top: 36, bottom: 42, left: 36, right: 36 },
    bufferPages: true,
    info: {
      Title: `VPK Billing Daily Sales Report - ${report.date}`,
      Author: 'VPK Billing Software',
    },
  });

  const bufferPromise = collectPdfBuffer(doc);
  const fonts = registerFonts(doc);

  let y = drawHeaderBanner(
    doc,
    fonts,
    'Daily Sales Report',
    report.displayDate,
    `Date code: ${report.date}  ·  Asia/Kolkata`
  );

  y = drawSummaryGrid(doc, fonts, y, [
    { label: 'Total Sales', value: formatMoney(report.summary.totalSales), highlight: true },
    { label: 'Cash Total', value: formatMoney(report.summary.cashCollection) },
    { label: 'UPI Total', value: formatMoney(report.summary.upiCollection) },
    { label: 'Khatha Total', value: formatMoney(report.summary.khathaCollection) },
    { label: 'Total Bills', value: String(report.summary.totalBills) },
    { label: 'Total Items', value: String(report.summary.totalItems) },
  ]);

  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const maxBodyY = doc.page.height - doc.page.margins.bottom - 26;

  // Landscape A4 content width = 841.89 - 72 = 769.89
  const columns: TableColumn[] = [
    { label: 'Bill #', width: 58, align: 'left' },
    { label: 'Time', width: 76, align: 'left' },
    { label: 'Items', width: 52, align: 'right' },
    { label: 'Total Amount', width: 100, align: 'right' },
    { label: 'Cash', width: 96, align: 'right' },
    { label: 'UPI', width: 96, align: 'right' },
    { label: 'Khatha', width: 96, align: 'right' },
    { label: 'Customer Name', width: contentWidth - 574, align: 'left' },
  ];

  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(COLORS.ink)
    .text('Bill Details', doc.page.margins.left, y, { lineBreak: false });
  y += 16;

  y = drawTableHeader(doc, fonts, y, columns);

  if (report.bills.length === 0) {
    doc
      .font(fonts.regular)
      .fontSize(9.5)
      .fillColor(COLORS.muted)
      .text('No bills recorded for this date.', doc.page.margins.left, y + 18, {
        width: contentWidth,
        align: 'center',
      });
    y += 46;
  } else {
    report.bills.forEach((bill, index) => {
      if (y + 22 > maxBodyY) {
        doc.addPage();
        y = doc.page.margins.top;
        y = drawTableHeader(doc, fonts, y, columns);
      }

      const isUnspecified =
        !bill.payments.cash.enabled &&
        !bill.payments.upi.enabled &&
        !bill.payments.khatha.enabled;

      y = drawTableRow(
        doc,
        fonts,
        y,
        columns,
        [
          `#${bill.billNumber}`,
          bill.displayTime,
          String(bill.itemCount),
          formatMoney(bill.totalAmount),
          bill.payments.cash.enabled && bill.payments.cash.amount > 0
            ? formatMoney(bill.payments.cash.amount)
            : '—',
          bill.payments.upi.enabled && bill.payments.upi.amount > 0
            ? formatMoney(bill.payments.upi.amount)
            : '—',
          bill.payments.khatha.enabled && bill.payments.khatha.amount > 0
            ? formatMoney(bill.payments.khatha.amount)
            : '—',
          bill.khathaCustomerName || (isUnspecified ? 'Unspecified' : '—'),
        ],
        { shaded: index % 2 === 1 }
      );
    });

    if (y + 26 > maxBodyY) {
      doc.addPage();
      y = doc.page.margins.top;
      y = drawTableHeader(doc, fonts, y, columns);
    }

    const unspecifiedPaise = Math.max(
      0,
      Math.round(report.summary.totalSales * 100) -
        Math.round(report.summary.cashCollection * 100) -
        Math.round(report.summary.upiCollection * 100) -
        Math.round(report.summary.khathaCollection * 100)
    );

    drawTableRow(
      doc,
      fonts,
      y,
      columns,
      [
        'Totals',
        `${report.summary.totalBills} bills`,
        String(report.summary.totalItems),
        formatMoney(report.summary.totalSales),
        formatMoney(report.summary.cashCollection),
        formatMoney(report.summary.upiCollection),
        formatMoney(report.summary.khathaCollection),
        unspecifiedPaise > 0 ? `Unspecified: ${formatMoney(unspecifiedPaise / 100)}` : '',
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
    margins: { top: 36, bottom: 42, left: 36, right: 36 },
    bufferPages: true,
    info: {
      Title: `VPK Billing Monthly Sales Report - ${report.month}`,
      Author: 'VPK Billing Software',
    },
  });

  const bufferPromise = collectPdfBuffer(doc);
  const fonts = registerFonts(doc);

  let y = drawHeaderBanner(
    doc,
    fonts,
    'Monthly Sales Report',
    report.displayMonth,
    `${report.startDate} to ${report.endDate}`
  );

  y = drawSummaryGrid(doc, fonts, y, [
    { label: 'Total Sales', value: formatMoney(report.summary.totalSales), highlight: true },
    { label: 'Cash Total', value: formatMoney(report.summary.cashCollection) },
    { label: 'UPI Total', value: formatMoney(report.summary.upiCollection) },
  ]);

  y = drawSummaryGrid(doc, fonts, y - 6, [
    { label: 'Khatha Total', value: formatMoney(report.summary.khathaCollection) },
    { label: 'Total Bills', value: String(report.summary.totalBills) },
    { label: 'Total Items', value: String(report.summary.totalItems) },
  ]);

  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right; // 523.28
  const maxBodyY = doc.page.height - doc.page.margins.bottom - 26;

  const columns: TableColumn[] = [
    { label: 'Date', width: 120, align: 'left' },
    { label: 'Bills', width: 52, align: 'right' },
    { label: 'Cash', width: 86, align: 'right' },
    { label: 'UPI', width: 86, align: 'right' },
    { label: 'Khatha', width: 86, align: 'right' },
    { label: 'Total Sales', width: contentWidth - 430, align: 'right' },
  ];

  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(COLORS.ink)
    .text('Daily Sales Breakdown', doc.page.margins.left, y, { lineBreak: false });
  y += 16;

  y = drawTableHeader(doc, fonts, y, columns);

  if (report.dailyBreakdown.length === 0) {
    doc
      .font(fonts.regular)
      .fontSize(9.5)
      .fillColor(COLORS.muted)
      .text('No bills recorded for this month.', doc.page.margins.left, y + 18, {
        width: contentWidth,
        align: 'center',
      });
  } else {
    report.dailyBreakdown.forEach((day, index) => {
      if (y + 22 > maxBodyY) {
        doc.addPage();
        y = doc.page.margins.top;
        y = drawTableHeader(doc, fonts, y, columns);
      }

      y = drawTableRow(
        doc,
        fonts,
        y,
        columns,
        [
          day.displayDate,
          String(day.totalBills),
          formatMoney(day.cashCollection),
          formatMoney(day.upiCollection),
          formatMoney(day.khathaCollection),
          formatMoney(day.totalSales),
        ],
        { shaded: index % 2 === 1 }
      );
    });

    if (y + 26 > maxBodyY) {
      doc.addPage();
      y = doc.page.margins.top;
      y = drawTableHeader(doc, fonts, y, columns);
    }

    drawTableRow(
      doc,
      fonts,
      y,
      columns,
      [
        'Monthly Totals',
        String(report.summary.totalBills),
        formatMoney(report.summary.cashCollection),
        formatMoney(report.summary.upiCollection),
        formatMoney(report.summary.khathaCollection),
        formatMoney(report.summary.totalSales),
      ],
      { bold: true, bgColor: COLORS.totalBg, textColor: COLORS.primary, rowHeight: 24 }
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
    report.search ? `Filter: "${report.search}"` : 'All Customers',
    'Recorded credit sales only'
  );

  y = drawSummaryGrid(doc, fonts, y, [
    { label: 'Total Recorded Credit', value: formatMoney(report.summary.totalRecorded), highlight: true },
    { label: 'Customers', value: String(report.summary.totalCustomers) },
    { label: 'Total Entries', value: String(report.summary.totalEntries) },
  ]);

  const marginLeft = doc.page.margins.left;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const maxBodyY = doc.page.height - doc.page.margins.bottom - 28;

  const entryColumns: TableColumn[] = [
    { label: 'Bill #', width: 70, align: 'left' },
    { label: 'Date', width: 165, align: 'left' },
    { label: 'Bill Total', width: 140, align: 'right' },
    { label: 'Khatha Amount', width: contentWidth - 375, align: 'right' },
  ];

  if (report.customers.length === 0) {
    doc
      .font(fonts.regular)
      .fontSize(9.5)
      .fillColor(COLORS.muted)
      .text('No Khatha credit entries found.', marginLeft, y + 18, {
        width: contentWidth,
        align: 'center',
      });
  } else {
    for (const customer of report.customers) {
      // Ensure customer header + table header + at least 1 row fit together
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
        .text(customer.customerName, marginLeft + 10, y + 6.5, {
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
