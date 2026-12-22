import mongoose from 'mongoose';
import type { BillDocument } from '../models/Bill.ts';
import { formatBusinessDateDisplay, formatTimeIST, getTodayBusinessDate } from '../utils/date.ts';

export interface BillDTO {
  id: string;
  billNumber: number;
  businessDate: string;
  displayDate: string;
  displayTime: string;
  totalAmount: number;
  itemCount: number;
  payments: {
    cash: { enabled: boolean; amount: number };
    upi: { enabled: boolean; amount: number };
    khatha: { enabled: boolean; amount: number };
  };
  khathaCustomerName: string;
  notes: string;
  isEditable: boolean;
  createdAt: string;
  updatedAt: string;
}

export function serializeBill(
  bill: Pick<
    BillDocument,
    | 'billNumber'
    | 'businessDate'
    | 'totalAmount'
    | 'itemCount'
    | 'payments'
    | 'khathaCustomerName'
    | 'notes'
    | 'createdAt'
    | 'updatedAt'
  > & { _id: mongoose.Types.ObjectId | string },
  todayDate: string = getTodayBusinessDate()
): BillDTO {
  const created = bill.createdAt instanceof Date ? bill.createdAt : new Date(bill.createdAt);
  const updated = bill.updatedAt instanceof Date ? bill.updatedAt : new Date(bill.updatedAt);

  return {
    id: bill._id.toString(),
    billNumber: bill.billNumber,
    businessDate: bill.businessDate,
    displayDate: formatBusinessDateDisplay(bill.businessDate),
    displayTime: formatTimeIST(created),
    totalAmount: Number(bill.totalAmount.toFixed(2)),
    itemCount: bill.itemCount,
    payments: {
      cash: {
        enabled: Boolean(bill.payments?.cash?.enabled),
        amount: Number((bill.payments?.cash?.amount || 0).toFixed(2)),
      },
      upi: {
        enabled: Boolean(bill.payments?.upi?.enabled),
        amount: Number((bill.payments?.upi?.amount || 0).toFixed(2)),
      },
      khatha: {
        enabled: Boolean(bill.payments?.khatha?.enabled),
        amount: Number((bill.payments?.khatha?.amount || 0).toFixed(2)),
      },
    },
    khathaCustomerName: bill.khathaCustomerName || '',
    notes: bill.notes || '',
    isEditable: bill.businessDate === todayDate,
    createdAt: created.toISOString(),
    updatedAt: updated.toISOString(),
  };
}
