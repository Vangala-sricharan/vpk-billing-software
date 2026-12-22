# VPK Billing Software — Phase 2

Complete retail billing management application built with React, Vite, Tailwind CSS, Recharts, Express.js, PDFKit, and MongoDB Atlas (`VPK_Billing`). Opens directly to the billing dashboard without login or authentication.

## Features Implemented

### Phase 1 Core (Preserved Intact)
- **Dashboard (`Home`)** — Opens to today's `Asia/Kolkata` date with date picker, Total Sales, Cash, UPI, Khatha, Total Bills, Total Items, Add New Bill button, and recent bills.
- **Date-Based Bills (`Bills`)** — Today supports create & edit; previous dates are read-only; future dates block creation. Daily numbering restarts at `#1` via atomic `daily_sequences` and unique `{ businessDate: 1, billNumber: 1 }`. Permanent deletion is disabled.
- **New / Edit Bill Form** — Split payments across Cash, UPI, and Khatha with exact integer-paise validation, live remaining balance, mandatory Khatha customer name, and idempotency key (`clientRequestId`).
- **Khatha** — Records customer credit sales only (no repayment/settlement invention) with customer search and customer-wise history synced on today's edits.

### Phase 2 Additions
- **Daily Reports** — Select any historical date to view totals, payment breakdown bar, average bill value, and full bill list (clickable for bill details).
- **Monthly Reports** — Select any month and year to view monthly totals, active billing days, daily sales bar chart, and interactive daily breakdown table (click any date to open its Daily Report).
- **PDF Exports (Server-Side via PDFKit)**
  - `GET /api/reports/daily/pdf?date=YYYY-MM-DD` — Landscape A4 Daily Sales Report PDF with VPK green-and-white header, summary cards, full bill table, totals, generation timestamp, and page numbering.
  - `GET /api/reports/monthly/pdf?month=YYYY-MM` — Portrait A4 Monthly Sales Report PDF with summary metrics, daily breakdown table, monthly totals, and page numbering.
  - `GET /api/reports/khatha/pdf?search=...` — Portrait A4 Khatha Recorded Credit Report PDF grouped by customer with subtotals, grand total, and page numbering.
- **Direct Access** — Admin login screen and authentication layer are fully removed; the app opens straight to the dashboard.

## Environment Variables

Configure in your hosting Secrets panel or local `.env` (see `.env.example`):

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `MONGODB_URI` | Yes | — | MongoDB Atlas connection string (server-side only). |
| `MONGODB_DB_NAME` | No | `VPK_Billing` | Target database name. |
| `APP_TIMEZONE` | No | `Asia/Kolkata` | Business date/time timezone. |
| `PORT` | No | `3000` | Server port. |

## MongoDB Collections (`VPK_Billing`)

1. `daily_sequences` — Atomic per-date bill sequence counter.
2. `bills` — Bill records with embedded payment breakdown and unique `{ businessDate: 1, billNumber: 1 }`.
3. `khatha_entries` — Recorded credit entries uniquely referencing `billId`.

## Commands & Deployment

```bash
npm install
npm run lint     # TypeScript typecheck
npm run build    # Build React frontend into dist/
npm run start    # Start production Express server (NODE_ENV=production)
```

For local development:
```bash
npm run dev      # Express + Vite dev server on port 3000
```
