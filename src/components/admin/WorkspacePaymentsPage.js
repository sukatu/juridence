import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, CreditCard, Loader2, Receipt, RefreshCw } from 'lucide-react';

import { apiGet } from '../../utils/api';

const money = (amount, currency = 'GHS') => new Intl.NumberFormat('en-GH', { style: 'currency', currency: currency || 'GHS' }).format(Number(amount || 0));
const date = (value) => value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not recorded';

const WorkspacePaymentsPage = ({ onNavigate }) => {
  const [data, setData] = useState({ payments: [], stats: {} });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      setData(await apiGet('/workspace/payments'));
    } catch (requestError) {
      setError(requestError.message || 'Payment records could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  if (loading) return <div className="dd-feature-loading"><Loader2 size={19} className="dd-spin" /> Loading payments</div>;

  const firstCurrency = data.payments?.[0]?.currency || 'GHS';
  return (
    <div className="dd-feature-page">
      <header className="dd-feature-heading">
        <div><p>JUR.PAY.001</p><h1>Payments</h1><span>Invoices and subscription payments available to this workspace.</span></div>
        <div><button type="button" onClick={() => load(true)} disabled={refreshing}><RefreshCw size={14} className={refreshing ? 'dd-spin' : ''} /> Refresh</button><button type="button" className="is-primary" onClick={() => onNavigate('billing-plan')}><CreditCard size={14} /> Billing &amp; plan</button></div>
      </header>
      {error && <div className="dd-inline-alert is-error"><AlertTriangle size={15} /> {error}</div>}

      <section className="dd-feature-metrics">
        <div><Receipt size={17} /><span>Payment records</span><strong>{Number(data.stats?.total || 0).toLocaleString()}</strong></div>
        <div><CheckCircle2 size={17} /><span>Completed</span><strong>{Number(data.stats?.paid || 0).toLocaleString()}</strong></div>
        <div><Clock3 size={17} /><span>Awaiting payment</span><strong>{Number(data.stats?.pending || 0).toLocaleString()}</strong></div>
        <div><CreditCard size={17} /><span>Outstanding value</span><strong className="is-date">{money(data.stats?.pending_value, firstCurrency)}</strong></div>
      </section>

      <section className="dd-panel">
        <header className="dd-panel-header"><div><h3>Payment history</h3><p>Transactions are read from the workspace billing records.</p></div><span className="dd-state is-live">Secure record</span></header>
        <div className="dd-table-scroll"><table className="dd-feature-table"><thead><tr><th>Reference</th><th>Billing period</th><th>Method</th><th className="dd-number">Amount</th><th>Status</th><th>Created</th><th>Paid</th></tr></thead><tbody>
          {(data.payments || []).map((payment) => <tr key={payment.id}><td className="dd-mono"><strong>{payment.reference}</strong></td><td>{date(payment.billing_period_start)} – {date(payment.billing_period_end)}</td><td>{payment.payment_method ? payment.payment_method.replaceAll('_', ' ') : 'Not recorded'}{payment.last_four ? ` · •••• ${payment.last_four}` : ''}</td><td className="dd-number">{money(payment.amount, payment.currency)}</td><td><span className={`dd-state ${payment.status === 'completed' ? 'is-live' : payment.status === 'pending' ? 'is-review' : 'is-error'}`}>{payment.status}</span></td><td>{date(payment.created_at)}</td><td>{date(payment.paid_at)}</td></tr>)}
          {!data.payments?.length && <tr><td colSpan="7" className="dd-empty-table">No payment records are attached to this workspace yet.</td></tr>}
        </tbody></table></div>
      </section>

      <div className="dd-feature-note"><Receipt size={16} /><span>Need a quotation, invoice copy or payment allocation?</span><button type="button" onClick={() => onNavigate('workspace-requests')}>Contact the service desk</button></div>
    </div>
  );
};

export default WorkspacePaymentsPage;
