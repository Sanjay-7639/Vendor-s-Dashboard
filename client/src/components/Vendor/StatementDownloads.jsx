import { useState } from 'react';
import { Download } from 'lucide-react';
import api from '../../services/api';
import { periods, workbook } from './statement';
import './statements.css';

export default function StatementDownloads({ today }) {
  const [month, setMonth] = useState(today.slice(0,7));
  const [from, setFrom] = useState(month + '-01');
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const invalid = !from || !to || from > to || to > today;

  async function download(startDate, endDate) {
    if (busy) return;
    setBusy(true);
    setMessage('Preparing statement…');
    try {
      const { data } = await api.get('/reports/my-statement', { params: { startDate, endDate } });
      if (!data.records.length && !data.feeds.length) {
        setMessage('No deliveries or deductions for these dates.');
        return;
      }
      const xlsx = await import('xlsx');
      const filename = 'Milk-statement_' + startDate + '_' + endDate + '.xlsx';
      xlsx.writeFile(workbook(xlsx, data), filename, { compression: true });
      setMessage('Download started · ' + filename);
    } catch {
      setMessage('Unable to download. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="statements" aria-labelledby="statement-title">
    <header>
      <div>
        <h2 id="statement-title">Payment statements</h2>
        <p>Download Excel with milk deliveries, feed deductions and net earnings. Both shifts included (IST).</p>
      </div>
      <input aria-label="Statement month" type="month" value={month} max={today.slice(0,7)}
        onChange={e => { setMonth(e.target.value); setMessage(''); }} />
    </header>
    <div className="period-options">
      {periods(month).map(({startDate, endDate}) => {
        const future = startDate > today;
        const ongoing = !future && today <= endDate;
        return <button type="button" key={startDate} disabled={busy || future}
          onClick={() => download(startDate, ongoing ? today : endDate)}>
          <span>{startDate.slice(-2)} M – {endDate.slice(-2)} E
            <small>{future ? 'Upcoming' : ongoing ? 'Download to date' : 'Download Excel'}</small>
          </span>
          <Download size={18} aria-hidden="true"/>
        </button>;
      })}
    </div>
    <form onSubmit={e => { e.preventDefault(); if (!invalid) download(from, to); }}>
      <label>From<input type="date" required value={from} max={today} onChange={e => { setFrom(e.target.value); setMessage(''); }}/></label>
      <label>To<input type="date" required value={to} max={today} onChange={e => { setTo(e.target.value); setMessage(''); }}/></label>
      <button className="btn-primary" disabled={busy || invalid}><Download size={16}/> Download range</button>
    </form>
    <p role="status">{message || (invalid ? 'Choose a valid range ending today or earlier.' : 'M = Morning · E = Evening · Both dates included')}</p>
  </section>;
}
