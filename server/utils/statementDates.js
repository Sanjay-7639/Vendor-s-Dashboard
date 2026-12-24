// Dairy business days always use IST, regardless of the server's time zone.
const day = 86400000;
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function dateRange(start, end) {
  if (!validDate(start) || !validDate(end) || end < start) return null;
  const midnight = date => new Date(date + 'T00:00:00+05:30');
  return { gte: midnight(start), lt: new Date(midnight(end).getTime() + day) };
}

function cycleEnd(start) {
  if (!validDate(start)) return null;
  const date = new Date(start);
  // Preserve rolling 10-day reports for manually chosen non-cycle start dates.
  if (date.getUTCDate() === 21) date.setUTCMonth(date.getUTCMonth() + 1, 0);
  else date.setUTCDate(date.getUTCDate() + 9);
  return date.toISOString().slice(0, 10);
}

const india = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
});
const istDay = value => india.format(new Date(value));

module.exports = { dateRange, cycleEnd, istDay };
