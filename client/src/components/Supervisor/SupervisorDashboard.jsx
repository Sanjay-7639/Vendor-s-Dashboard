import DeviceInputs from './DeviceInputs';
import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import './CollectionDesk.css';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import PendriveImportModal from '../Common/PendriveImportModal';
import MemberRecordsModal from './MemberRecordsModal';
import { Milk, Sun, Moon, UserPlus, HardDrive, Search, X, FileText, Check, ChevronDown } from 'lucide-react';

const code = v => v.memberId || v.userId;
const vendorLabel = v => v.name + ' · ' + code(v);
const measurements = [
  ['quantity', 'Quantity', 'L', '0.0'],
  ['fat', 'FAT', '%', '0.0'],
  ['snf', 'SNF', '%', '8.5'],
];

export default function SupervisorDashboard() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const [vendors, setVendors] = useState([]);
  const [form, setForm] = useState({ vendorId: '', quantity: '', fat: '', snf: '', shift: 'MORNING' });
  const [vendorSearch, setVendorSearch] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [active, setActive] = useState(-1);
  const [loadFailed, setLoadFailed] = useState(false);
  const search = useRef(null);
  const quantity = useRef(null);
  const dropdownRef = useRef(null);

  const [message, setMessage] = useState({ text: '', ok: true });
  const [loading, setLoading] = useState(false);
  const [fetchingVendors, setFetchingVendors] = useState(true);
  const [showPendriveModal, setShowPendriveModal] = useState(false);
  
  const [showCreateVendor, setShowCreateVendor] = useState(false);
  const [vendorForm, setVendorForm] = useState({ userId: '', name: '', password: '' });
  const [vendorMsg, setVendorMsg] = useState({ text: '', ok: true });
  const [vendorLoading, setVendorLoading] = useState(false);
  const [assignedRoutes, setAssignedRoutes] = useState([]);

  const loadVendors = async () => {
    setFetchingVendors(true);
    setLoadFailed(false);
    try {
      const [vendRes, routeRes] = await Promise.all([
        api.get('/vendors'),
        api.get('/routes').catch(() => ({ data: [] }))
      ]);
      const vData = vendRes.data;
      setVendors(Array.isArray(vData) ? vData : []);

      const allRoutes = Array.isArray(routeRes.data) ? routeRes.data : [];
      if (user?.role === 'SUPERVISOR') {
        const myR = allRoutes.filter(r => r.supervisorId === user?.id || r.supervisor?.id === user?.id || r.supervisor?.userId === user?.userId);
        setAssignedRoutes(myR);
      } else {
        setAssignedRoutes(allRoutes);
      }
    } catch (err) {
      console.error('Failed to load vendors:', err);
      setLoadFailed(true);
    } finally {
      setFetchingVendors(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(loadVendors, 0);
    return () => clearTimeout(timer);
  }, [pathname]); // eslint-disable-line

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleCreateVendor = async (e) => {
    e.preventDefault();
    setVendorLoading(true);
    setVendorMsg({ text: '', ok: true });
    try {
      await api.post('/vendors', { ...vendorForm, role: 'VENDOR' });
      setVendorMsg({ text: 'Vendor created successfully!', ok: true });
      setVendorForm({ userId: '', name: '', password: '' });
      setShowCreateVendor(false);
      loadVendors();
    } catch (err) {
      setVendorMsg({ text: err.response?.data?.message || 'Failed to create vendor', ok: false });
    } finally {
      setVendorLoading(false);
    }
  };

  const selected = vendors.find(v => v.id === form.vendorId);
  const query = vendorSearch.trim().toLowerCase();
  const matches = !query || selected ? vendors : vendors.filter(v =>
    [v.name, v.memberId, v.userId].some(value => String(value ?? '').toLowerCase().includes(query))
  );
  const open = isDropdownOpen && !loadFailed && !fetchingVendors;
  const pending = useRef(false);

  useEffect(() => {
    if (open && active >= 0) document.getElementById('vendor-option-' + active)?.scrollIntoView({block:'nearest'});
  }, [active, open]);

  function choose(vendor) {
    setForm(prev => prev.vendorId && prev.vendorId !== vendor.id ? { ...prev, vendorId: vendor.id, quantity: '', fat: '', snf: '' } : { ...prev, vendorId: vendor.id });
    setVendorSearch(vendorLabel(vendor));
    setIsDropdownOpen(false);
    setActive(-1);
    setMessage({ text: '', ok: true });
    quantity.current?.focus();
  }

  function findVendor(value) {
    setForm(prev => prev.vendorId ? { ...prev, vendorId: '', quantity: '', fat: '', snf: '' } : prev);
    setVendorSearch(value);
    setActive(-1);
    setIsDropdownOpen(true);
    setMessage({ text: '', ok: true });
  }

  function searchKeys(e) {
    if (e.key === 'Escape') setIsDropdownOpen(false);
    if (e.key === 'Tab') setIsDropdownOpen(false);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setIsDropdownOpen(true);
      setActive(i => Math.min(matches.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1))));
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (open && matches[active]) choose(matches[active]);
      else if (selected) quantity.current?.focus();
      else if (matches.length === 1) choose(matches[0]);
      else setIsDropdownOpen(true);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (pending.current || !selected || fetchingVendors || loadFailed) return;
    pending.current = true;
    setLoading(true);
    setMessage({ text: '', ok: true });
    try {
      const res = await api.post('/records', {
        vendorId: selected.id,
        quantity: parseFloat(form.quantity),
        fat: parseFloat(form.fat),
        snf: parseFloat(form.snf) || 8.5,
        shift: form.shift,
      });
      const price = res.data?.totalPrice;
      const amount = price != null && Number.isFinite(Number(price)) ? ' · ₹' + Number(price).toFixed(2) : '';
      setMessage({ text: 'Saved ' + form.quantity + ' L for ' + vendorLabel(selected) + amount, ok: true });
      setForm(prev => ({ ...prev, vendorId: '', quantity: '', fat: '', snf: '' }));
      setVendorSearch('');
      setActive(-1);
      setIsDropdownOpen(false);
    } catch (err) {
      setMessage({ text: err.response?.data?.message || 'Could not confirm the save. Check collection history before retrying.', ok: false });
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  return (
    <DashboardLayout title="Milk collection">
      <div className="collection-desk">
        <form onSubmit={handleSubmit} className="entry-card">
          <fieldset disabled={loading}>
            <div className="entry-head">
              <div><h2>New collection</h2>
                <time>{new Date().toLocaleDateString('en-IN', {weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kolkata'})}</time>
              </div>
              <div role="group" aria-label="Shift" className="entry-shifts">
                {['MORNING','EVENING'].map(shift => (
                  <button type="button" key={shift} aria-pressed={form.shift === shift}
                    onClick={() => setForm(prev => prev.shift === shift ? prev : { ...prev, shift, quantity:'', fat:'', snf:'' })}>
                    {shift === 'MORNING' ? <><Sun size={17}/>Morning</> : <><Moon size={17}/>Evening</>}
                  </button>
                ))}
              </div>
            </div>
            {message.text && <div className={message.ok ? 'entry-feedback' : 'entry-feedback problem'} role={message.ok ? 'status' : 'alert'}>{message.text}</div>}
            <div className="vendor-line">
              <label htmlFor="vendor-search">Vendor</label>
              {selected && <button type="button" onClick={() => setSelectedMember(selected)}><FileText size={15}/>View records</button>}
            </div>
            <div ref={dropdownRef} className="entry-lookup">
              <div className={'entry-field' + (selected ? ' chosen' : '')}>
                {selected ? <Check size={19}/> : <Search size={19}/>}
                <input ref={search} id="vendor-search" role="combobox" aria-controls="vendor-options"
                  aria-expanded={open} aria-autocomplete="list" autoComplete="off"
                  aria-activedescendant={open && matches[active] ? 'vendor-option-' + active : undefined}
                  placeholder={fetchingVendors ? 'Loading vendors…' : 'Search by name or member ID'}
                  value={vendorSearch} onChange={e => findVendor(e.target.value)}
                  onFocus={e => { e.target.select(); setIsDropdownOpen(true); }}
                  onClick={() => setIsDropdownOpen(true)} onKeyDown={searchKeys}/>
                <button type="button" tabIndex={-1} aria-label={vendorSearch ? 'Clear vendor' : 'Browse vendors'}
                  onClick={() => {
                    if (vendorSearch) findVendor('');
                    else setIsDropdownOpen(!open);
                    search.current?.focus();
                  }}>{vendorSearch ? <X size={18}/> : <ChevronDown size={18}/>}</button>
              </div>
              {loadFailed && <div role="alert">Could not load vendors. <button type="button" onClick={loadVendors}>Retry</button></div>}
              {open && <div id="vendor-options" role="listbox" aria-label="Vendors">
                {matches.length === 0 && <p>No matching vendors</p>}
                {matches.map((v,i) => <div key={v.id} id={'vendor-option-' + i} role="option"
                  aria-selected={selected?.id === v.id} className={i === active ? 'highlight' : ''}
                  onMouseDown={e => e.preventDefault()} onClick={() => choose(v)}>
                  <span>{v.name}<small>{v.route?.name}</small></span><b>{code(v)}</b>
                </div>)}
              </div>}
            </div>
            <DeviceInputs scope={selected ? JSON.stringify([selected.id, form.shift]) : null}
              apply={values => setForm(prev => ({ ...prev, ...values }))}/>
            <div className="entry-values">
              {measurements.map(([key,name,unit,placeholder]) =>
                <label key={key}>{name}{key === 'snf' && <small> optional</small>}
                  <span className="entry-field">
                    <input ref={key === 'quantity' ? quantity : null} type="number" inputMode="decimal"
                      required={key !== 'snf'} min="0.001" step="0.001" placeholder={placeholder}
                      value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })}/>
                    {unit}
                  </span>
                </label>)}
            </div>
            <div className="entry-note">Leave SNF blank to use 8.5%.</div>
            <button type="submit" className="entry-save" disabled={!selected || loading || fetchingVendors || loadFailed}>
              <Milk size={19}/>{loading ? 'Saving…' : 'Save collection'}
            </button>
          </fieldset>
        </form>
        <div className="entry-tools">
          <button type="button" onClick={() => setShowCreateVendor(!showCreateVendor)} aria-expanded={showCreateVendor}>
            <UserPlus size={17}/>{showCreateVendor ? 'Cancel' : 'Add vendor'}
          </button>
          <button type="button" onClick={() => setShowPendriveModal(true)}><HardDrive size={17}/>Import from USB</button>
        </div>
        {vendorMsg.text && <p role="status">{vendorMsg.text}</p>}
        {showCreateVendor && <form className="entry-card new-vendor" onSubmit={handleCreateVendor}>
          {Object.entries({userId:'User ID',name:'Full name',password:'Password'}).map(([key,label]) =>
            <label key={key}>{label}<input type={key === 'password' ? 'password' : 'text'}
              autoComplete={key === 'password' ? 'new-password' : 'off'} required className="form-input"
              value={vendorForm[key]} onChange={e => setVendorForm({...vendorForm,[key]:e.target.value})}/></label>)}
          <button className="entry-save" disabled={vendorLoading}>{vendorLoading ? 'Creating…' : 'Create vendor'}</button>
        </form>}
        {assignedRoutes.length > 0 && <details className="entry-routes">
          <summary>Routes ({assignedRoutes.length})</summary>
          <p>{assignedRoutes.map(r => r.name).join(', ')}</p>
        </details>}
      </div>
      {/* USB Pendrive Import Modal */}
      <PendriveImportModal
        isOpen={showPendriveModal}
        onClose={() => setShowPendriveModal(false)}
        onImportSuccess={() => {
          setMessage({ text: 'Records successfully imported from USB Pendrive!', ok: true });
          loadVendors();
        }}
      />

      {/* Individual Member Records Modal */}
      {selectedMember && (
        <MemberRecordsModal
          vendor={selectedMember}
          onClose={() => setSelectedMember(null)}
        />
      )}
    </DashboardLayout>
  );
}
