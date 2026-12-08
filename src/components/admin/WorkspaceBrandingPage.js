import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Image, Loader2, Palette, RefreshCw, Save } from 'lucide-react';

import { apiGet, apiPatch } from '../../utils/api';

const WorkspaceBrandingPage = () => {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setForm(await apiGet('/workspace/branding'));
    } catch (requestError) {
      setError(requestError.message || 'Organisation branding could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = ['app_name', 'app_tagline', 'logo_url', 'primary_color', 'secondary_color', 'accent_color', 'font_family']
        .reduce((result, key) => ({ ...result, [key]: form[key] || null }), {});
      const saved = await apiPatch('/workspace/branding', payload);
      setForm(saved);
      setNotice('Organisation branding was saved.');
    } catch (requestError) {
      setError(requestError.detail || requestError.message || 'Branding could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="dd-feature-loading"><Loader2 size={19} className="dd-spin" /> Loading organisation branding</div>;
  if (!form) return <div className="dd-inline-alert is-error"><AlertTriangle size={15} /> {error || 'Branding is unavailable.'}</div>;

  return (
    <div className="dd-feature-page">
      <header className="dd-feature-heading">
        <div><p>JUR.ADM.002</p><h1>Customise Juridence</h1><span>Apply approved organisation branding to your workspace and generated report identity.</span></div>
        <button type="button" onClick={load}><RefreshCw size={14} /> Reset preview</button>
      </header>
      {error && <div className="dd-inline-alert is-error"><AlertTriangle size={15} /> {error}</div>}
      {notice && <div className="dd-inline-alert"><CheckCircle2 size={15} /> {notice}</div>}
      {!form.can_manage && <div className="dd-inline-alert is-info"><Palette size={15} /> Only a workspace administrator can change organisation branding. You can review the current settings below.</div>}

      <div className="dd-branding-layout">
        <form className="dd-settings-panel dd-branding-form" onSubmit={save}>
          <header><div><h2>Organisation identity</h2><p>Use clear, accessible colours and an approved logo URL.</p></div><span>{form.organization}</span></header>
          <div>
            <label><span>Product name</span><input disabled={!form.can_manage} value={form.app_name || ''} onChange={(event) => update('app_name', event.target.value)} /></label>
            <label><span>Workspace tagline</span><input disabled={!form.can_manage} value={form.app_tagline || ''} onChange={(event) => update('app_tagline', event.target.value)} /></label>
            <label className="is-wide"><span>Logo URL</span><input disabled={!form.can_manage} type="url" value={form.logo_url || ''} onChange={(event) => update('logo_url', event.target.value)} placeholder="https://example.com/logo.png" /></label>
            <label><span>Primary colour</span><div className="dd-colour-field"><input disabled={!form.can_manage} type="color" value={form.primary_color || '#022658'} onChange={(event) => update('primary_color', event.target.value.toUpperCase())} /><input disabled={!form.can_manage} value={form.primary_color || ''} onChange={(event) => update('primary_color', event.target.value)} /></div></label>
            <label><span>Secondary colour</span><div className="dd-colour-field"><input disabled={!form.can_manage} type="color" value={form.secondary_color || '#0A3270'} onChange={(event) => update('secondary_color', event.target.value.toUpperCase())} /><input disabled={!form.can_manage} value={form.secondary_color || ''} onChange={(event) => update('secondary_color', event.target.value)} /></div></label>
            <label><span>Accent colour</span><div className="dd-colour-field"><input disabled={!form.can_manage} type="color" value={form.accent_color || '#1D5FB8'} onChange={(event) => update('accent_color', event.target.value.toUpperCase())} /><input disabled={!form.can_manage} value={form.accent_color || ''} onChange={(event) => update('accent_color', event.target.value)} /></div></label>
            <label><span>Font family</span><select disabled={!form.can_manage} value={form.font_family || 'Inter'} onChange={(event) => update('font_family', event.target.value)}><option>Inter</option><option>Satoshi</option><option>Arial</option><option>Georgia</option></select></label>
          </div>
          <footer><span>Changes apply to this organisation only.</span><button type="submit" className="is-primary" disabled={!form.can_manage || saving}><Save size={14} /> {saving ? 'Saving…' : 'Save branding'}</button></footer>
        </form>

        <section className="dd-brand-preview" style={{ '--preview-primary': form.primary_color, '--preview-secondary': form.secondary_color, '--preview-accent': form.accent_color, fontFamily: form.font_family }}>
          <header><span>{form.logo_url ? <img src={form.logo_url} alt="Organisation logo preview" /> : <Image size={24} />}</span><div><strong>{form.app_name || 'Juridence'}</strong><small>{form.organization}</small></div></header>
          <div><p>Workspace preview</p><h2>{form.app_tagline || 'Due diligence platform'}</h2><article><strong>Counterparty review</strong><span>Traceable court and registry intelligence</span><button type="button">Open report</button></article></div>
          <footer><i /><i /><i /><span>Preview only</span></footer>
        </section>
      </div>
    </div>
  );
};

export default WorkspaceBrandingPage;
