import React, { useMemo, useState } from 'react';
import { BookOpenCheck, FileSearch, HelpCircle, Search, ShieldCheck } from 'lucide-react';

const FAQS = [
  ['Searching', 'Why do I confirm an entity before opening records?', 'Confirmation keeps records for similarly named people and institutions separate. Select the subject whose aliases and source counts match the party you are reviewing.'],
  ['Searching', 'What does a partial name match mean?', 'Every significant word in the enquiry appears in the indexed name or alias, but the text is not identical. Confirm the source record before relying on it.'],
  ['Reports', 'What is the difference between a full report and an item report?', 'A full report covers every indexed record linked to the subject. An item report is limited to one selected case, judgment or notice and clearly states that narrower scope.'],
  ['Reports', 'Can a report replace review of the original source?', 'No. Reports are screening and risk-assessment tools. Material findings should be checked against the cited court record, judgment or official publication.'],
  ['Monitoring', 'How does Monitor Parties work?', 'Juridence rechecks monitored subjects as indexed data changes. New cases, judgments and Registrar notices are surfaced in the workspace.'],
  ['Data', 'Where can I see when information was captured?', 'Open Data Assurance Controls or Data Sources. Records retain source, publication and capture dates wherever the source provides them.'],
  ['Data', 'How do I request a correction?', 'Open Legal Centre and choose the correction process, or submit a request with the record reference and supporting source material.'],
  ['Requests', 'Where do service desk responses appear?', 'Progress is shown in Requests & Tracking. A posted response also appears in Mailbox against the same request reference.'],
  ['Security', 'Are searches and report downloads logged?', 'Yes. Authenticated searches, reports and relevant administrative activity are included in the workspace audit trail.'],
  ['Security', 'Who can change organisation branding or team access?', 'Only a workspace administrator can manage organisation-level settings. Standard members can review the current configuration but cannot save changes.'],
  ['Billing', 'Where can I find invoices and payment history?', 'Open Payments for transactions linked to the workspace and Billing & Plan for subscription limits and plan information.'],
];

const FaqCentrePage = ({ onNavigate }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [open, setOpen] = useState(0);
  const categories = ['All', ...new Set(FAQS.map(([group]) => group))];
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return FAQS.map((item, index) => ({ item, index })).filter(({ item }) => (category === 'All' || item[0] === category) && (!needle || item.join(' ').toLowerCase().includes(needle)));
  }, [category, query]);

  return (
    <div className="dd-feature-page">
      <header className="dd-feature-heading"><div><p>JUR.HLP.002</p><h1>FAQs centre</h1><span>Practical answers for searches, reports, monitoring, data assurance and workspace administration.</span></div><button type="button" className="is-primary" onClick={() => onNavigate('help-training')}><BookOpenCheck size={14} /> Help &amp; training</button></header>
      <section className="dd-faq-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search frequently asked questions" /></section>
      <div className="dd-faq-layout">
        <aside>{categories.map((item) => <button type="button" key={item} className={category === item ? 'is-active' : ''} onClick={() => setCategory(item)}>{item}<span>{item === 'All' ? FAQS.length : FAQS.filter(([group]) => group === item).length}</span></button>)}</aside>
        <section className="dd-faq-list">
          {filtered.map(({ item: [group, question, answer], index }) => <article key={question} className={open === index ? 'is-open' : ''}><button type="button" onClick={() => setOpen(open === index ? -1 : index)}><span><small>{group}</small><strong>{question}</strong></span><HelpCircle size={17} /></button>{open === index && <div><p>{answer}</p></div>}</article>)}
          {!filtered.length && <div className="dd-empty-state"><Search size={18} /><div><strong>No matching answers</strong><p>Try a broader term or choose another category.</p></div></div>}
        </section>
      </div>
      <section className="dd-faq-links"><button type="button" onClick={() => onNavigate('dashboard-search')}><FileSearch size={17} /><span><strong>Start an enquiry</strong><small>Search the indexed databases</small></span></button><button type="button" onClick={() => onNavigate('data-assurance')}><ShieldCheck size={17} /><span><strong>Data assurance</strong><small>Review provenance and controls</small></span></button><button type="button" onClick={() => onNavigate('workspace-requests')}><HelpCircle size={17} /><span><strong>Ask the service desk</strong><small>Submit and track a request</small></span></button></section>
    </div>
  );
};

export default FaqCentrePage;
