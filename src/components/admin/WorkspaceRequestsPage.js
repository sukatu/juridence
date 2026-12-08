import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileText,
  Inbox,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';

import { apiGet, apiPost } from '../../utils/api';

const REQUEST_TYPES = [
  ['case_details', 'Case details'],
  ['legal_documents', 'Legal or source documents'],
  ['court_records', 'Court records'],
  ['financial_information', 'Due diligence review'],
  ['profile_information', 'Entity profile information'],
  ['contact_details', 'Contact details'],
  ['management_details', 'Management details'],
  ['legal_history', 'Legal history'],
  ['other', 'Other request'],
];
const ENTITY_TYPES = [['company', 'Company'], ['person', 'Individual'], ['bank', 'Bank'], ['insurance', 'Insurance company'], ['case', 'Case']];
const PRIORITIES = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['urgent', 'Urgent']];
const labelFor = (list, value) => list.find(([key]) => key === value)?.[1] || value || 'Not recorded';
const formatDate = (value) => value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not recorded';
const statusLabel = (value) => ({ pending: 'Submitted', in_progress: 'In progress', completed: 'Delivered', rejected: 'Declined', cancelled: 'Cancelled' }[value] || value);
const statusClass = (value) => value === 'completed' ? 'is-live' : value === 'in_progress' ? 'is-info' : ['rejected', 'cancelled'].includes(value) ? 'is-error' : 'is-review';

const EMPTY_FORM = { request_type: 'financial_information', entity_type: 'company', entity_name: '', case_suit_number: '', priority: 'medium', is_urgent: false, message: '' };

const WorkspaceRequestsPage = ({ onNavigate }) => {
  const [data, setData] = useState({ requests: [], stats: {} });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(null);
  const [composing, setComposing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      setData(await apiGet('/workspace/requests', { limit: 250 }));
    } catch (requestError) {
      setError(requestError.message || 'Requests could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (data.requests || []).filter((item) => {
      const matchesStatus = !status || item.status === status;
      const matchesQuery = !needle || [item.reference, item.entity_name, item.case_suit_number, item.message, item.requester_name]
        .some((value) => String(value || '').toLowerCase().includes(needle));
      return matchesStatus && matchesQuery;
    });
  }, [data.requests, query, status]);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = { ...form, is_urgent: form.priority === 'urgent' || form.is_urgent };
      const created = await apiPost('/workspace/requests', payload);
      setNotice(`${created.reference} was submitted to the Juridence service desk.`);
      setForm(EMPTY_FORM);
      setComposing(false);
      await load(true);
    } catch (requestError) {
      setError(requestError.detail || requestError.message || 'The request could not be submitted.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="dd-feature-loading"><Loader2 size={19} className="dd-spin" /> Loading requests</div>;

  return (
    <div className="dd-feature-page">
      <header className="dd-feature-heading">
        <div><p>JUR.REQ.001</p><h1>Requests &amp; tracking</h1><span>Request research, source documents or specialist assistance and follow every stage to delivery.</span></div>
        <div><button type="button" onClick={() => load(true)} disabled={refreshing}><RefreshCw size={14} className={refreshing ? 'dd-spin' : ''} /> Refresh</button><button type="button" className="is-primary" onClick={() => setComposing(true)}><Plus size={14} /> New request</button></div>
      </header>

      {error && <div className="dd-inline-alert is-error"><AlertTriangle size={15} /> {error}</div>}
      {notice && <div className="dd-inline-alert"><CheckCircle2 size={15} /> {notice}<button type="button" onClick={() => setNotice('')}><X size={14} /></button></div>}

      <section className="dd-feature-metrics">
        <div><FileText size={17} /><span>All requests</span><strong>{Number(data.stats?.total || 0).toLocaleString()}</strong></div>
        <div><Clock3 size={17} /><span>Open</span><strong>{Number(data.stats?.open || 0).toLocaleString()}</strong></div>
        <div><CheckCircle2 size={17} /><span>Delivered</span><strong>{Number(data.stats?.completed || 0).toLocaleString()}</strong></div>
        <div><Inbox size={17} /><span>Desk replies</span><strong>{(data.requests || []).filter((item) => item.response_message).length.toLocaleString()}</strong></div>
      </section>

      <section className="dd-panel">
        <div className="dd-feature-toolbar">
          <label><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Reference, subject or request" /></label>
          <select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option value="pending">Submitted</option><option value="in_progress">In progress</option><option value="completed">Delivered</option><option value="rejected">Declined</option><option value="cancelled">Cancelled</option></select>
          <span>{filtered.length.toLocaleString()} shown</span>
        </div>
        <div className="dd-table-scroll"><table className="dd-feature-table"><thead><tr><th>Reference</th><th>Subject</th><th>Request</th><th>Priority</th><th>Status</th><th>Submitted</th><th /></tr></thead><tbody>
          {filtered.map((item) => <tr key={item.id}><td className="dd-mono"><strong>{item.reference}</strong></td><td>{item.entity_name || item.case_suit_number || 'General request'}</td><td>{labelFor(REQUEST_TYPES, item.request_type)}</td><td><span className={`dd-state ${['urgent', 'high'].includes(item.priority) ? 'is-error' : item.priority === 'medium' ? 'is-review' : 'is-live'}`}>{labelFor(PRIORITIES, item.priority)}</span></td><td><span className={`dd-state ${statusClass(item.status)}`}>{statusLabel(item.status)}</span></td><td>{formatDate(item.created_at)}</td><td><button type="button" className="dd-row-icon" onClick={() => setSelected(item)} aria-label={`Open ${item.reference}`}><ChevronRight size={15} /></button></td></tr>)}
          {!filtered.length && <tr><td colSpan="7" className="dd-empty-table">No requests match the current filters.</td></tr>}
        </tbody></table></div>
      </section>

      <div className="dd-feature-note"><Inbox size={16} /><span>Responses from the service desk also appear in Mailbox.</span><button type="button" onClick={() => onNavigate('workspace-mailbox')}>Open mailbox</button></div>

      {composing && <div className="dd-feature-modal-backdrop" role="presentation"><form className="dd-feature-modal" onSubmit={submit}>
        <header><div><p>JUR.REQ.002</p><h2>New service request</h2></div><button type="button" onClick={() => setComposing(false)} aria-label="Close"><X size={18} /></button></header>
        <div className="dd-feature-form-grid">
          <label><span>Request type</span><select value={form.request_type} onChange={(event) => setForm({ ...form, request_type: event.target.value })}>{REQUEST_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label><span>Record type</span><select value={form.entity_type} onChange={(event) => setForm({ ...form, entity_type: event.target.value })}>{ENTITY_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label><span>Subject or entity name</span><input value={form.entity_name} onChange={(event) => setForm({ ...form, entity_name: event.target.value })} placeholder="Name of the subject" /></label>
          <label><span>Suit number, if applicable</span><input value={form.case_suit_number} onChange={(event) => setForm({ ...form, case_suit_number: event.target.value })} placeholder="e.g. GJ/0622/2020" /></label>
          <label><span>Priority</span><select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>{PRIORITIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="is-check"><input type="checkbox" checked={form.is_urgent} onChange={(event) => setForm({ ...form, is_urgent: event.target.checked })} /><span>Mark as time-sensitive</span></label>
          <label className="is-wide"><span>What do you need?</span><textarea required minLength="10" value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} rows="6" placeholder="Describe the decision, deadline and information required." /></label>
        </div>
        <footer><button type="button" onClick={() => setComposing(false)}>Cancel</button><button type="submit" className="is-primary" disabled={saving}>{saving ? 'Submitting…' : 'Submit request'}</button></footer>
      </form></div>}

      {selected && <div className="dd-feature-modal-backdrop" role="presentation"><section className="dd-feature-modal is-detail">
        <header><div><p>{selected.reference}</p><h2>{selected.entity_name || selected.case_suit_number || 'General request'}</h2></div><button type="button" onClick={() => setSelected(null)} aria-label="Close"><X size={18} /></button></header>
        <div className="dd-request-thread">
          <article className="is-sent"><header><strong>{selected.requester_name || 'Workspace user'}</strong><time>{formatDate(selected.created_at)}</time></header><p>{selected.message}</p></article>
          {selected.response_message ? <article className="is-received"><header><strong>Juridence service desk</strong><time>{formatDate(selected.updated_at || selected.completed_at)}</time></header><p>{selected.response_message}</p></article> : <div className="dd-thread-pending"><Clock3 size={16} /><span>The service desk has not posted a response yet.</span></div>}
        </div>
        <footer><span className={`dd-state ${statusClass(selected.status)}`}>{statusLabel(selected.status)}</span><button type="button" onClick={() => setSelected(null)}>Close</button></footer>
      </section></div>}
    </div>
  );
};

export default WorkspaceRequestsPage;
