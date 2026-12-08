import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock3, Inbox, Loader2, Mail, RefreshCw, Send } from 'lucide-react';

import { apiGet } from '../../utils/api';

const formatDate = (value) => value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not recorded';

const WorkspaceMailboxPage = ({ onNavigate }) => {
  const [requests, setRequests] = useState([]);
  const [folder, setFolder] = useState('inbox');
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const data = await apiGet('/workspace/requests', { limit: 250 });
      setRequests(data.requests || []);
      const first = (data.requests || []).find((item) => item.response_message) || data.requests?.[0];
      setSelectedId((current) => current || first?.id || null);
    } catch (requestError) {
      setError(requestError.message || 'Mailbox could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const messages = useMemo(() => {
    if (folder === 'inbox') return requests.filter((item) => item.response_message);
    return requests;
  }, [folder, requests]);
  const selected = requests.find((item) => item.id === selectedId) || messages[0];

  if (loading) return <div className="dd-feature-loading"><Loader2 size={19} className="dd-spin" /> Loading mailbox</div>;

  return (
    <div className="dd-feature-page">
      <header className="dd-feature-heading">
        <div><p>JUR.MSG.001</p><h1>Mailbox</h1><span>Messages linked to research, document and due diligence requests in this workspace.</span></div>
        <div><button type="button" onClick={() => load(true)} disabled={refreshing}><RefreshCw size={14} className={refreshing ? 'dd-spin' : ''} /> Refresh</button><button type="button" className="is-primary" onClick={() => onNavigate('workspace-requests')}><Send size={14} /> New request</button></div>
      </header>
      {error && <div className="dd-inline-alert is-error"><AlertTriangle size={15} /> {error}</div>}

      <section className="dd-mailbox-shell">
        <aside>
          <button type="button" className={folder === 'inbox' ? 'is-active' : ''} onClick={() => setFolder('inbox')}><Inbox size={15} /><span>Inbox</span><b>{requests.filter((item) => item.response_message).length}</b></button>
          <button type="button" className={folder === 'sent' ? 'is-active' : ''} onClick={() => setFolder('sent')}><Send size={15} /><span>Sent requests</span><b>{requests.length}</b></button>
        </aside>
        <div className="dd-mailbox-list">
          <header><strong>{folder === 'inbox' ? 'Service desk replies' : 'Submitted requests'}</strong><span>{messages.length.toLocaleString()}</span></header>
          {messages.map((item) => <button type="button" key={item.id} className={(selected?.id === item.id) ? 'is-active' : ''} onClick={() => setSelectedId(item.id)}><Mail size={14} /><span><strong>{item.entity_name || item.case_suit_number || 'General request'}</strong><small>{folder === 'inbox' ? item.response_message : item.message}</small></span><time>{formatDate(folder === 'inbox' ? (item.updated_at || item.completed_at) : item.created_at)}</time></button>)}
          {!messages.length && <div className="dd-empty-state"><Inbox size={18} /><div><strong>{folder === 'inbox' ? 'No replies yet' : 'No requests sent'}</strong><p>New service desk correspondence will appear here.</p></div></div>}
        </div>
        <div className="dd-mailbox-reader">
          {selected ? <>
            <header><div><p>{selected.reference}</p><h2>{selected.entity_name || selected.case_suit_number || 'General request'}</h2></div><span className={`dd-state ${selected.status === 'completed' ? 'is-live' : selected.status === 'in_progress' ? 'is-info' : 'is-review'}`}>{selected.status?.replace('_', ' ')}</span></header>
            <article className="is-sent"><header><strong>{selected.requester_name || 'Workspace user'}</strong><time>{formatDate(selected.created_at)}</time></header><p>{selected.message}</p></article>
            {selected.response_message ? <article className="is-received"><header><strong>Juridence service desk</strong><time>{formatDate(selected.updated_at || selected.completed_at)}</time></header><p>{selected.response_message}</p></article> : <div className="dd-thread-pending"><Clock3 size={16} /><span>This request is awaiting a service desk reply.</span></div>}
          </> : <div className="dd-mailbox-placeholder"><Mail size={24} /><strong>Select a message</strong><p>Choose a conversation to read its request and response.</p></div>}
        </div>
      </section>
    </div>
  );
};

export default WorkspaceMailboxPage;
