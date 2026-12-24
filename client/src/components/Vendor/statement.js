const localDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
});
export const istDay = value => localDate.format(new Date(value));
const display = date => date.split('-').reverse().join('/');
export function periods(month) {
  if (!/^\d{4}-(0[1-9]|1[012])$/.test(month)) return [];
  const last = new Date(month + '-01T00:00:00Z');
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  return [['01','10'], ['11','20'], ['21',String(last.getUTCDate())]].map(([a,b]) =>
    ({ startDate: month + '-' + a, endDate: month + '-' + b }));
}

export function workbook(xlsx, { name, code, startDate, endDate, records, feeds }) {
  const { book_new, book_append_sheet, aoa_to_sheet } = xlsx.utils;
  const book = book_new();
  const sum = (items, key, decimals) => Number(items.reduce((n, item) => n + item[key], 0).toFixed(decimals));
  const gross = sum(records, 'totalPrice', 2);
  const deductions = sum(feeds, 'totalPrice', 2);
  const litres = sum(records, 'quantity', 3);
  function add(title, rows, widths) {
    const sheet = aoa_to_sheet(rows);
    sheet['!cols'] = widths.map(wch => ({ wch }));
    book_append_sheet(book, sheet, title);
  }
  add('Summary', [
    ['Milk collection statement', 'Vendor’s Dairy'],
    ['Vendor', name], ['Member ID', String(code)],
    ['From', display(startDate) + ' Morning'], ['Through', display(endDate) + ' Evening'],
    ['Time zone', 'India (IST)'], ['Generated on', display(istDay(Date.now()))],
    ['Deliveries', records.length], ['Milk (L)', litres],
    ['Gross milk earnings (INR)', gross], ['Feed deductions (INR)', deductions],
    ['Net for period (INR)', Number((gross - deductions).toFixed(2))],
    [], ['Payment status', 'This statement does not confirm payment.'],
  ], [31, 48]);
  const entries = records.map(r => [istDay(r.date), r.shift, r.quantity, r.fat, r.snf, r.totalPrice]);
  entries.sort((a,b) => a[0].localeCompare(b[0]) || b[1].localeCompare(a[1]));
  add('Milk deliveries', [
    ['Date (IST)', 'Shift', 'Litres', 'FAT (%)', 'SNF (%)', 'Amount (INR)'],
    ...entries.map(([date,...row]) => [display(date), ...row]),
    ['Total', '', litres, '', '', gross],
  ], [17,16,14,14,14,20]);
  add('Feed deductions', [
    ['Date (IST)', 'Company', 'Quantity', 'Unit price (INR)', 'Deduction (INR)'],
    ...feeds.map(f => [display(istDay(f.date)), f.company, f.quantity, f.unitPrice, f.totalPrice]),
    ['Total', '', '', '', deductions],
  ], [17,34,14,21,22]);
  return book;
}
