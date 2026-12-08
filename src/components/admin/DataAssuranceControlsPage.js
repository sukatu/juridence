import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileCheck2,
  Fingerprint,
  Loader2,
  RefreshCw,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react';

import { apiGet } from '../../utils/api';

const formatNumber = (value) => Number(value || 0).toLocaleString();
const formatDate = (value) => {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const controls = [
  ['Source provenance', 'Every record retains its originating database, source document and capture date.', Fingerprint],
  ['Structured validation', 'Suit numbers, notice types, dates and entity names are checked before indexing.', FileCheck2],
  ['Entity resolution', 'Aliases are grouped without merging unrelated people or institutions into one subject.', SearchCheck],
  ['Controlled corrections', 'Source-backed corrections remain reviewable and auditable after publication.', ShieldCheck],
];

const DataAssuranceControlsPage = ({ onNavigate }) => {
  const [overview, setOverview] = useState(null);
  const [lifecycle, setLifecycle] = useState(null);
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');
    const [overviewResult, lifecycleResult, sourceResult] = await Promise.allSettled([
      apiGet('/dashboard-search/overview'),
      apiGet('/company-lifecycle/stats'),
      apiGet('/company-lifecycle/sources'),
    ]);
    if (overviewResult.status === 'fulfilled') setOverview(overviewResult.value);
    if (lifecycleResult.status === 'fulfilled') setLifecycle(lifecycleResult.value);
    if (sourceResult.status === 'fulfilled') {
      const value = sourceResult.value;
      setSources(Array.isArray(value) ? value : (value?.sources || []));
    }
    if (overviewResult.status === 'rejected') {
      setError(overviewResult.reason?.message || 'Data assurance metrics could not be loaded.');
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const totals = overview?.totals || {};
  const indexedRecords = Number(totals.court_records || 0)
    + Number(totals.lifecycle_notices || 0)
    + Number(totals.gazette_records || 0);
  const coverage = useMemo(() => overview?.coverage || [], [overview]);
  const latestCapture = useMemo(() => {
    const values = sources
      .map((source) => source.captured_at || source.capture_date || source.published_at || source.updated_at)
      .filter(Boolean)
      .map((value) => new Date(value))
      .filter((date) => !Number.isNaN(date.getTime()));
    return values.length ? new Date(Math.max(...values.map((date) => date.getTime()))) : null;
  }, [sources]);

  if (loading) {
    return <div className="dd-feature-loading"><Loader2 size={19} className="dd-spin" /> Loading assurance controls</div>;
  }

  return (
    <div className="dd-feature-page">
      <header className="dd-feature-heading">
        <div><p>JUR.DAT.002</p><h1>Data assurance controls</h1><span>How records are captured, checked, corrected and kept traceable before they reach a search or report.</span></div>
        <button type="button" onClick={() => load(true)} disabled={refreshing}><RefreshCw size={14} className={refreshing ? 'dd-spin' : ''} /> Refresh</button>
      </header>

      {error && <div className="dd-inline-alert is-error"><AlertTriangle size={15} /> {error}</div>}

      <section className="dd-feature-metrics">
        <div><Database size={17} /><span>Indexed records</span><strong>{formatNumber(indexedRecords)}</strong></div>
        <div><SearchCheck size={17} /><span>Searchable subjects</span><strong>{formatNumber(totals.searchable_subjects)}</strong></div>
        <div><FileCheck2 size={17} /><span>Source documents</span><strong>{formatNumber(totals.bulletin_sources || sources.length)}</strong></div>
        <div><CheckCircle2 size={17} /><span>Latest source capture</span><strong className="is-date">{formatDate(latestCapture)}</strong></div>
      </section>

      <div className="dd-feature-two-column">
        <section className="dd-panel">
          <header className="dd-panel-header"><div><h3>Control framework</h3><p>Controls applied across court, judgment and Registrar datasets.</p></div><span className="dd-state is-live">Active</span></header>
          <div className="dd-assurance-controls">
            {controls.map(([title, description, Icon]) => <article key={title}><Icon size={18} /><div><strong>{title}</strong><p>{description}</p></div><CheckCircle2 size={15} /></article>)}
          </div>
        </section>

        <section className="dd-panel">
          <header className="dd-panel-header"><div><h3>Registrar quality checks</h3><p>Coverage retained from Companies Bulletin imports.</p></div></header>
          <dl className="dd-assurance-summary">
            <div><dt>Lifecycle notices</dt><dd>{formatNumber(totals.lifecycle_notices || lifecycle?.total_notices)}</dd></div>
            <div><dt>Source bulletins</dt><dd>{formatNumber(totals.bulletin_sources || lifecycle?.total_sources || sources.length)}</dd></div>
            <div><dt>Companies represented</dt><dd>{formatNumber(lifecycle?.unique_companies || lifecycle?.total_companies)}</dd></div>
            <div><dt>Records requiring source verification</dt><dd>{formatNumber(lifecycle?.records_without_source || 0)}</dd></div>
          </dl>
          <div className="dd-feature-actions"><button type="button" onClick={() => onNavigate('data-sources')}>Open source register</button><button type="button" onClick={() => onNavigate('legal-centre')}>Read data-source notice</button></div>
        </section>
      </div>

      <section className="dd-panel">
        <header className="dd-panel-header"><div><h3>Live database coverage</h3><p>Operational datasets currently available to workspace searches and reports.</p></div><button type="button" className="dd-table-link" onClick={() => onNavigate('dashboard-search')}>Run an enquiry</button></header>
        <div className="dd-table-scroll"><table className="dd-feature-table"><thead><tr><th>Database</th><th>Publisher / source</th><th className="dd-number">Records</th><th>Last indexed</th><th>Status</th></tr></thead><tbody>
          {coverage.map((item) => <tr key={item.key}><td><strong>{item.database}</strong></td><td>{item.source || 'Source metadata retained'}</td><td className="dd-number">{formatNumber(item.records)}</td><td>{formatDate(item.updated_at)}</td><td><span className="dd-state is-live">Available</span></td></tr>)}
          {!coverage.length && <tr><td colSpan="5" className="dd-empty-table">No coverage records are currently available.</td></tr>}
        </tbody></table></div>
      </section>

      <div className="dd-feature-note"><ShieldCheck size={16} /><span>Assurance controls improve traceability; they do not replace review of the cited source where a finding is material.</span></div>
    </div>
  );
};

export default DataAssuranceControlsPage;
