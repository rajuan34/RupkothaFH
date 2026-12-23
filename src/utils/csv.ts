import { Order } from '../types';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function exportOrdersToCsv(orders: Order[], filename = 'rupkotha-orders.csv') {
  const headers = [
    'Order ID',
    'Date',
    'Customer Name',
    'Phone',
    'District',
    'Address',
    'Items',
    'Subtotal',
    'Discount',
    'Delivery Fee',
    'Total',
    'Payment Method',
    'Payment Status',
    'TrxID',
    'Order Status',
    'Courier',
    'Tracking Number',
    'Internal Notes',
  ];

  const rows = orders.map((o) => [
    o.id,
    new Date(o.createdAt).toLocaleString(),
    o.customerName,
    o.phone,
    o.district,
    [o.address, o.upazila].filter(Boolean).join(', '),
    o.items.map((i) => `${i.name} (${i.color}/${i.size}) x${i.quantity}`).join(' | '),
    o.subtotal,
    o.discount,
    o.deliveryFee,
    o.total,
    o.paymentMethod,
    o.paymentStatus,
    o.paymentTrxId || '',
    o.orderStatus,
    o.courier || '',
    o.trackingNumber || '',
    o.internalNotes || '',
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
