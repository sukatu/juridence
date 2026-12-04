import React, { useState } from 'react';
import {
  BookOpenCheck,
  Building2,
  CreditCard,
  FileText,
  LifeBuoy,
  PanelTop,
  PlayCircle,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';

const walkthroughs = [
  {
    id: 'search',
    title: 'Search and open a record',
    description: 'Run an entity enquiry, confirm the correct result and open its consolidated record.',
    duration: '0:30',
    icon: Search,
  },
  {
    id: 'report',
    title: 'Generate and download a report',
    description: 'Create a due diligence report, review its findings and download the final PDF.',
    duration: '0:30',
    icon: FileText,
  },
  {
    id: 'tabs',
    title: 'Work with records and comparisons',
    description: 'Keep related research in view and compare the records that matter to your review.',
    duration: '0:25',
    icon: PanelTop,
  },
  {
    id: 'request',
    title: 'Request further research',
    description: 'Describe the scope of additional research or supporting documents your team needs.',
    duration: '0:50',
    icon: Send,
  },
  {
    id: 'track',
    title: 'Track work and updates',
    description: 'Follow the progress of requested work, invoices and service updates in one place.',
    duration: '0:35',
    icon: CreditCard,
  },
  {
    id: 'admin',
    title: 'Manage your organisation',
    description: 'Review users, roles, account limits and organisation settings from the workspace.',
    duration: '0:30',
    icon: ShieldCheck,
  },
];

const guides = [
  {
    title: 'Search and confirm the subject',
    copy: 'Search by a company, person or suit number. Open the matching entity only after checking its aliases, type and record counts.',
  },
  {
    title: 'Read a consolidated record',
    copy: 'Use the summary first, then open pending cases, judgments, corporate lifecycle notices and prior reports without scrolling through unrelated data.',
  },
  {
    title: 'Choose the right report scope',
    copy: 'A full entity report covers the confirmed subject across available records. An item report covers only the selected case, judgment or notice.',
  },
  {
    title: 'Verify source and date metadata',
    copy: 'Check the source publication, capture date, court or registry reference and relevant event date before relying on a material finding.',
  },
  {
    title: 'Monitor an entity',
    copy: 'Add an entity to the watchlist when your team needs to revisit its legal or corporate position as new records are added.',
  },
  {
    title: 'Keep access accountable',
    copy: 'Use individual accounts, appropriate roles and audit logs. Do not share credentials or export reports to unauthorised recipients.',
  },
];

const HelpTrainingPage = ({ onNavigate }) => {
  const [activeId, setActiveId] = useState(walkthroughs[0].id);
  const active = walkthroughs.find((walkthrough) => walkthrough.id === activeId) || walkthroughs[0];

  return (
    <section className="dd-module-shell dd-help-page">
      <div className="dd-module-heading">
        <div>
          <p className="dd-eyebrow">Workspace guidance</p>
          <h2>Help &amp; training</h2>
          <p>Short product walkthroughs and practical guidance for reliable due diligence work.</p>
        </div>
        <div className="dd-heading-actions">
          <button type="button" className="dd-button dd-button-secondary" onClick={() => onNavigate?.('dashboard-search')}>
            <Search size={14} /> Start an enquiry
          </button>
          <button type="button" className="dd-button dd-button-primary" onClick={() => onNavigate?.('due-diligence-reports')}>
            <FileText size={14} /> Open reports
          </button>
        </div>
      </div>

      <div className="dd-help-layout">
        <article className="dd-help-player">
          <header>
            <span><PlayCircle size={17} /></span>
            <div>
              <small>Product walkthrough</small>
              <h3>{active.title}</h3>
              <p>{active.description}</p>
            </div>
            <strong>{active.duration}</strong>
          </header>
          <video
            key={active.id}
            controls
            preload="metadata"
            poster={`/training/${active.id}.jpg`}
            aria-label={`${active.title} walkthrough`}
          >
            <source src={`/training/${active.id}.webm`} type="video/webm" />
            Your browser does not support the video element.
          </video>
        </article>

        <aside className="dd-help-playlist" aria-label="Training videos">
          <header>
            <div><small>Training library</small><h3>Six guided workflows</h3></div>
            <span>{walkthroughs.length} videos</span>
          </header>
          <div>
            {walkthroughs.map((walkthrough, index) => {
              const Icon = walkthrough.icon;
              return (
                <button
                  type="button"
                  key={walkthrough.id}
                  className={walkthrough.id === active.id ? 'is-active' : ''}
                  onClick={() => setActiveId(walkthrough.id)}
                  aria-pressed={walkthrough.id === active.id}
                >
                  <span className="dd-help-index">{index + 1}</span>
                  <Icon size={16} />
                  <span><strong>{walkthrough.title}</strong><small>{walkthrough.duration}</small></span>
                </button>
              );
            })}
          </div>
        </aside>
      </div>

      <section className="dd-help-guides">
        <header>
          <div><BookOpenCheck size={18} /><span><small>Quick reference</small><h3>Work with confidence</h3></span></div>
          <p>Use these checks alongside your organisation's review policy.</p>
        </header>
        <div className="dd-help-guide-grid">
          {guides.map((guide, index) => (
            <article key={guide.title}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <div><h4>{guide.title}</h4><p>{guide.copy}</p></div>
            </article>
          ))}
        </div>
      </section>

      <section className="dd-help-support">
        <LifeBuoy size={20} />
        <div>
          <h3>Need help with a record?</h3>
          <p>Preserve the entity ID, suit number or report reference when asking your workspace administrator for support.</p>
        </div>
        <button type="button" className="dd-button dd-button-secondary" onClick={() => onNavigate?.('legal-centre')}>
          <Building2 size={14} /> Review the Legal Centre
        </button>
      </section>
    </section>
  );
};

export default HelpTrainingPage;
