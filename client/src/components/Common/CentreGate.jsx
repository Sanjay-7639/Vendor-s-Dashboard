import { createElement, useEffect, useState } from 'react';
import { MapPin, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import './centre.css';

export default function CentreGate({ page: Page, reports, directory, ...props }) {
  const { user } = useAuth();
  const [routes, setRoutes] = useState(null);
  // Keep the shift when switching centres. Remount the form to discard all member data.
  const [collectionShift, setCollectionShift] = useState('MORNING');
  const [id, select] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/routes', { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setRoutes(data.filter(r =>
        user.role === 'ADMIN' || r.supervisorId === user.id
      ).map(r => ({ id: r.id, label: r.centreLabel || r.name })));
    }).catch(() => { if (!controller.signal.aborted) setRoutes(false); });
    return () => controller.abort();
  }, [attempt, user.id, user.role]);

  if (routes === null) return <p role="status">Loading centres…</p>;
  if (!routes) return <p role="alert">Unable to load centres. <button onClick={() => { setRoutes(null); retry(n => n+1); }}>Retry</button></p>;
  const options = routes.map(r => routes.some(other => other.id !== r.id && other.label === r.label)
    ? { ...r, label: r.label + ' (' + r.id.slice(-6) + ')' } : r);
  if (user.role === 'ADMIN' && reports) options.push({id:'ALL', label:'All centres'});
  if (user.role === 'ADMIN' && directory) options.push({id:'UNASSIGNED', label:'Unassigned vendors'});
  const selected = options.find(c => c.id === id);
  if (!selected) return <section className="centre-pick">
    <MapPin size={25} color="#087858"/>
    <h2>Select a collection centre</h2>
    <p>{options.length ? 'Choose where you’re working before looking up a member.' : 'No centres assigned. Contact your administrator.'}</p>
    {options.map(c => <button key={c.id} type="button" onClick={() => select(c.id)}>
      {c.label}<ChevronRight size={18} aria-hidden="true"/>
    </button>)}
  </section>;
  return <>
    <div className="centre-current"><MapPin size={17} aria-hidden="true"/>
      <label>Centre
        <select value={id} onChange={e => select(e.target.value)}>
          {options.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
    </div>
    {createElement(Page, { key: id, routeId: id === 'ALL' ? undefined : id, centreName: selected.label, collectionShift, setCollectionShift, ...props })}
  </>;
}
