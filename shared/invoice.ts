/** What stands on an invoice about the company that writes it. Without a tax number it charges no VAT. */
export type Seller = { name: string; address: string; phone: string | null; trn: string | null };
export type InvoiceLine = {
  order: number;
  /** As 2026-12-31. */
  day: string;
  town: string;
  goods: string;
  kg: number;
  /** Whole AED, without VAT. */
  fee: number;
};
export type Invoice = {
  id: number;
  number: number;
  day: string;
  customer: string;
  customerAddress: string | null;
  customerTrn: string | null;
  seller: Seller;
  lines: InvoiceLine[];
  /** Percent VAT. */
  rate: number;
  paid: boolean;
};
export type InvoiceRow = Pick<
  Invoice,
  'id' | 'number' | 'day' | 'customer' | 'customerAddress' | 'customerTrn' | 'rate' | 'paid'
> & { net: number };

export const VAT = 5;
/** What stands on the invoices of the demo company. The number also makes them say that it is made up. */
export const EXAMPLE = {
  address: 'Example Building, Street 1',
  phone: '+97140000000',
  trn: '100000000000000',
};

/** Prices are whole AED and VAT is whole percent, so counted in fils nothing has to be rounded. */
export const vatOf = (net: number, rate: number) => net * rate;
export const totalOf = (net: number, rate: number) => net * 100 + vatOf(net, rate);
