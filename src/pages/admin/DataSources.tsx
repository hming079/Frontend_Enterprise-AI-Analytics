import { useState } from 'react';
import { CheckCircle, Database, XCircle } from 'lucide-react';
import { Field, FormError, inputClass } from '../../components/AuthForm';
import { useFeedback } from '../../components/Feedback';
import { Badge, Button, card, errorText, LoadState, Notice, page } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { useSubmit } from '../../hooks/useSubmit';
import { sourceApi, type ConnectionReport, type Source, type SourceInput } from '../../lib/adminApi';
import { formatDateTime } from '../../lib/format';

const blank: SourceInput = { name: '', host: '', port: 5432, database: '', schema: 'public', username: '', password: '', ssl_mode: 'prefer', source_id: null };

/** "postgresql://user:password@host:5432/database?sslmode=require" -> form fields */
function parseConnectionString(text: string): Partial<SourceInput> {
  const url = new URL(text.trim().replace(/^postgres(ql)?(\+\w+)?:/, 'http:'));
  if (!url.hostname || url.pathname.length < 2) throw new Error();
  return {
    host: url.hostname, port: Number(url.port || 5432), database: decodeURIComponent(url.pathname.slice(1)),
    username: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    ssl_mode: url.searchParams.get('sslmode') ?? 'prefer', source_id: null,
  };
}

function SourceForm({ initial, onSaved, onCancel }: { initial: SourceInput; onSaved: (report: ConnectionReport) => void; onCancel: () => void }) {
  const { confirm } = useFeedback();
  const { busy, error, setError, run, onSubmit } = useSubmit();
  const [form, setForm] = useState(initial);
  const [link, setLink] = useState('');
  const [report, setReport] = useState<ConnectionReport | null>(null);
  const set = (change: Partial<SourceInput>) => { setForm(f => ({ ...f, ...change })); setReport(null); };

  const applyLink = () => {
    try {
      set(parseConnectionString(link));
      setLink('');
      setError('');
    } catch {
      setError('This is not a PostgreSQL connection string. Example: postgresql://user:password@host:5432/database');
    }
  };
  const save = async () => {
    const ok = await confirm({
      title: 'Use this data source?',
      message: 'Questions and dashboards of every user will read it. Accounts, permissions, history and the glossary of the current source are kept, and you can switch back.',
      confirmLabel: 'Save Changes',
    });
    if (ok) await run(async () => onSaved(await sourceApi.save(form)));
  };

  return (
    <form onSubmit={onSubmit(async () => { setReport(null); setReport(await sourceApi.test(form)); })} className={`${card} p-5 space-y-4`}>
      <h2 className="text-base font-600 text-slate-900">{form.source_id ? 'Edit connection' : 'New connection'}</h2>
      <div className="flex gap-2">
        <input aria-label="Connection string" value={link} onChange={e => setLink(e.target.value)} placeholder="Paste a connection string (optional)" autoComplete="off" className={inputClass} />
        <Button disabled={!link} onClick={applyLink}>Fill in</Button>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field id="src-name" label="Name" required maxLength={255} value={form.name} onChange={e => set({ name: e.target.value })} />
        <Field id="src-host" label="Host" required value={form.host} onChange={e => set({ host: e.target.value })} />
        <Field id="src-port" label="Port" type="number" min={1} max={65535} required value={form.port} onChange={e => set({ port: Number(e.target.value) })} />
        <Field id="src-db" label="Database" required value={form.database} onChange={e => set({ database: e.target.value })} />
        <Field id="src-user" label="Username" required autoComplete="off" value={form.username} onChange={e => set({ username: e.target.value })} hint="An account that can only read." />
        <Field id="src-pass" label="Password" type="password" autoComplete="new-password" value={form.password} onChange={e => set({ password: e.target.value })} hint={form.source_id ? 'Leave empty to keep the saved password.' : 'Stored encrypted and never shown again.'} />
        <Field id="src-schema" label="Schema" required value={form.schema} onChange={e => set({ schema: e.target.value })} />
        <div>
          <label htmlFor="src-ssl" className="block text-xs font-500 text-slate-700 mb-1.5">SSL</label>
          <select id="src-ssl" className={inputClass} value={form.ssl_mode} onChange={e => set({ ssl_mode: e.target.value })}>
            {['disable', 'prefer', 'require', 'verify-full'].map(mode => <option key={mode}>{mode}</option>)}
          </select>
        </div>
      </div>
      <FormError message={error} />
      {report && (
        <Notice tone="green">
          <p className="font-600">{report.message} PostgreSQL {report.server_version}.</p>
          <p className="mt-1">{report.tables.length} readable tables: {report.tables.slice(0, 12).join(', ')}{report.tables.length > 12 && '...'}</p>
          {report.store_tables.length > 0 && <p className="mt-1">Limited by store: {report.store_tables.join(', ')}</p>}
        </Notice>
      )}
      {report?.warnings.map(w => <Notice key={w}>{w}</Notice>)}
      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" disabled={busy}>{busy ? 'Checking...' : 'Test Connection'}</Button>
        <Button variant="primary" disabled={busy || !report} title={report ? undefined : 'Test the connection first'} onClick={() => void save()}>Save Changes</Button>
      </div>
    </form>
  );
}

export default function DataSources() {
  const { toast, confirm } = useFeedback();
  const { data, error, loading, reload } = useLoad(sourceApi.get);
  const [form, setForm] = useState<SourceInput | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [switching, setSwitching] = useState(false);
  const active = data?.sources.find(s => s.is_active);
  const others = data?.sources.filter(s => !s.is_active) ?? [];

  const finish = (report: ConnectionReport) => {
    setForm(null);
    setWarnings([...report.warnings, 'Check in Schema & Metadata which tables questions may use.']);
    toast('success', report.message);
    void reload();
  };
  const activate = async (source: Source) => {
    if (!await confirm({ title: `Switch to "${source.name}"?`, message: 'Questions and dashboards of every user will read it from now on.', confirmLabel: 'Switch' })) return;
    setSwitching(true);
    try {
      finish(await sourceApi.activate(source.id));
    } catch (err) {
      toast('error', errorText(err));
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className={`${page} max-w-4xl`}>
      <p className="text-sm text-slate-500">The system reads one PostgreSQL database at a time and never writes to it.</p>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={() => void reload()} />
      {warnings.map(w => <Notice key={w}>{w}</Notice>)}
      {active && data && (
        <section aria-label="Current source" className={`${card} p-5`}>
          <div className="flex flex-wrap items-start gap-3">
            <Database size={20} className="text-primary-600 mt-0.5" />
            <div className="flex-1 min-w-52">
              <h2 className="text-base font-600 text-slate-900">{active.name}</h2>
              <p className="text-sm text-slate-600 break-all">{active.username}@{active.host}:{active.port}/{active.database}, schema {active.schema}</p>
              <p className="text-xs text-slate-500 mt-1">{active.from_environment ? 'Defined in the server environment. ' : ''}{active.last_synced_at ? `Schema read ${formatDateTime(active.last_synced_at)}` : 'Schema not read yet'}</p>
            </div>
            <Badge tone={data.connected ? 'green' : 'red'}>{data.connected ? <CheckCircle size={12} /> : <XCircle size={12} />}{data.connected ? 'Connected' : 'Not connected'}</Badge>
          </div>
          {data.error && <div className="mt-3"><Notice tone="red">{data.error}</Notice></div>}
          {!form && (
            <div className="mt-4 flex flex-wrap gap-2">
              {!active.from_environment && <Button onClick={() => setForm({ ...blank, ...active, host: active.host!, port: active.port!, username: active.username!, password: '', source_id: active.id })}>Edit</Button>}
              <Button variant="primary" onClick={() => setForm(blank)}>Connect another database</Button>
            </div>
          )}
        </section>
      )}
      {form && <SourceForm key={form.source_id ?? 'new'} initial={form} onSaved={finish} onCancel={() => setForm(null)} />}
      {others.length > 0 && (
        <section aria-label="Saved sources" className={card}>
          <h2 className="px-5 py-3 text-sm font-600 text-slate-900 border-b border-slate-100">Saved sources, not in use</h2>
          <ul className="divide-y divide-slate-100">
            {others.map(s => (
              <li key={s.id} className="px-5 py-3 flex flex-wrap items-center gap-3">
                <span className="flex-1 min-w-52 text-sm"><strong className="font-500 text-slate-900">{s.name}</strong><span className="block text-xs text-slate-500">{s.host}:{s.port}/{s.database}, schema {s.schema}</span></span>
                <Button disabled={switching} onClick={() => void activate(s)}>{switching ? 'Checking...' : 'Use this source'}</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
