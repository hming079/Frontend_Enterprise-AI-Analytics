import { Fragment, useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import Pagination from '../../components/Pagination';
import { Badge, card, LoadState, page, Stat, statusTone, Tabs, td, th } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { actionName, costText, monitorApi, ranges, type AuditEntry, type RangeName } from '../../lib/adminApi';
import { columnTitle, compact, formatDateTime } from '../../lib/format';

const moduleNames: Record<string, string> = { text_to_sql: 'Text-to-SQL', rag: 'Documents (RAG)', embedding: 'Embeddings', benchmark: 'Benchmark' };

function Details({ entry }: { entry: AuditEntry }) {
  const { question, sql, citations, error, warnings, ...rest } = (entry.details ?? {}) as Record<string, unknown>;
  const cited = (citations as { document: string; page: number }[] | undefined) ?? [];
  const others = Object.entries(rest).filter(([, value]) => value !== null && value !== '' && !(Array.isArray(value) && !value.length));
  return (
    <div className="px-4 pb-4 pl-11 space-y-3 text-sm">
      {question != null && <p className="text-slate-900 break-words"><span className="block text-xs text-slate-500">Question</span>{String(question)}</p>}
      {error != null && <p className={`break-words ${entry.status === 'DENIED' ? 'text-amber-800' : 'text-red-700'}`}><span className="block text-xs text-slate-500">{entry.status === 'DENIED' ? 'Access warning' : 'Message'}</span>{String(error)}</p>}
      {Array.isArray(warnings) && warnings.map(w => <p key={String(w)} className="text-amber-800">{String(w)}</p>)}
      {sql != null && <pre tabIndex={0} aria-label="SQL" className="p-3 rounded-lg bg-slate-900 text-slate-100 text-xs overflow-x-auto whitespace-pre-wrap">{String(sql)}</pre>}
      {cited.length > 0 && <div><span className="block text-xs text-slate-500">Sources</span><ul className="list-disc pl-5 text-slate-800">{cited.map((c, i) => <li key={i}>{c.document}, page {c.page}</li>)}</ul></div>}
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        {[['Address', entry.ip_address], ['Object', [entry.resource_type, entry.resource_id].filter(Boolean).join(' ')], ...others.map(([key, value]) => [columnTitle(key), typeof value === 'object' ? JSON.stringify(value) : String(value)])]
          .filter(([, value]) => value).map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-slate-500">{label}</dt><dd className="text-slate-800 break-all">{value}</dd></div>)}
      </dl>
    </div>
  );
}

function Logs() {
  const [text, setText] = useState('');
  const [filters, setFilters] = useState({ search: '', action: '', status: '', from: '', to: '', page: 1, page_size: 25 });
  const { data, error, loading, reload } = useLoad(useCallback(() => monitorApi.audit(filters), [filters]));
  const [open, setOpen] = useState<number | null>(null);
  const set = (change: Partial<typeof filters>) => setFilters(f => ({ ...f, page: 1, ...change }));
  const control = 'px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white';

  useEffect(() => {
    const timer = setTimeout(() => setFilters(f => (f.search === text ? f : { ...f, search: text, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-56 max-w-sm">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input aria-label="Search logs" value={text} onChange={e => setText(e.target.value)} placeholder="Search by user or question..." className={`${control} w-full pl-9`} />
        </div>
        <select aria-label="Event" value={filters.action} onChange={e => set({ action: e.target.value })} className={`${control} max-w-60`}>
          <option value="">All events</option>
          {data?.actions.map(action => <option key={action} value={action}>{actionName(action)}</option>)}
        </select>
        <select aria-label="Status" value={filters.status} onChange={e => set({ status: e.target.value })} className={control}>
          <option value="">All statuses</option>
          {data?.statuses.map(status => <option key={status} value={status}>{columnTitle(status.toLowerCase())}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-xs text-slate-600">From<input type="date" value={filters.from} max={filters.to || undefined} onChange={e => set({ from: e.target.value })} className={control} /></label>
        <label className="flex items-center gap-1.5 text-xs text-slate-600">To<input type="date" value={filters.to} min={filters.from || undefined} onChange={e => set({ to: e.target.value })} className={control} /></label>
      </div>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={() => void reload()} />
      {data && (
        <div className={`${card} overflow-hidden`}>
          {!data.items.length ? <p className="p-10 text-center text-sm text-slate-500">No matching log.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50"><tr>{['Time', 'User', 'Event', 'Status', 'Time taken', 'Tokens'].map(h => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map(entry => {
                    const expanded = open === entry.log_id;
                    const question = entry.details?.question;
                    return (
                      <Fragment key={entry.log_id}>
                        <tr>
                          <td className={`${td} whitespace-nowrap`}>
                            <button type="button" aria-expanded={expanded} aria-label={`Details of entry ${entry.log_id}`} onClick={() => setOpen(expanded ? null : entry.log_id)} className="flex items-center gap-2 text-left">
                              {expanded ? <ChevronDown size={14} className="text-slate-500" /> : <ChevronRight size={14} className="text-slate-500" />}{formatDateTime(entry.created_at)}
                            </button>
                          </td>
                          <td className={td}>{entry.username ?? (entry.details?.username ? `${String(entry.details.username)} (not signed in)` : 'Unknown')}</td>
                          <td className={td}>{actionName(entry.action)}{question != null && <span className="block text-xs text-slate-500 max-w-md truncate">{String(question)}</span>}</td>
                          <td className={td}><Badge tone={statusTone(entry.status)}>{entry.status.toLowerCase()}</Badge></td>
                          <td className={`${td} tabular-nums whitespace-nowrap`}>{entry.latency_ms === null ? '' : `${(entry.latency_ms / 1000).toFixed(2)} s`}</td>
                          <td className={`${td} tabular-nums`}>{entry.tokens?.toLocaleString('en-US') ?? ''}</td>
                        </tr>
                        {expanded && <tr className="!border-t-0"><td colSpan={6}><Details entry={entry} /></td></tr>}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {data.total > 0 && <Pagination page={filters.page} pageSize={filters.page_size} total={data.total} disabled={loading}
            onPageChange={number => setFilters(f => ({ ...f, page: number }))} onPageSizeChange={page_size => set({ page_size })} />}
        </div>
      )}
    </>
  );
}

function Statistics() {
  const [range, setRange] = useState<RangeName>('30d');
  const { data, error, loading, reload } = useLoad(useCallback(() => monitorApi.usage(range), [range]));
  const accuracy = data?.system.sql_accuracy;
  const table = (title: string, first: string, rows: { key: string; name: string; note?: string; row: NonNullable<typeof data>['by_user'][number] | NonNullable<typeof data>['by_model'][number] }[]) => (
    <section className={`${card} overflow-hidden`}>
      <div className="overflow-x-auto">
        <table className="w-full">
          <caption className="px-4 py-3 text-left text-sm font-600 text-slate-900">{title}</caption>
          <thead className="bg-slate-50"><tr>{[first, 'Calls', 'Input tokens', 'Output tokens', 'Errors', 'Average time', 'Cost'].map(h => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ key, name, note, row }) => (
              <tr key={key} className="tabular-nums">
                <td className={td}>{name}{note && <span className="block text-xs text-slate-500">{note}</span>}</td>
                <td className={td}>{row.calls.toLocaleString('en-US')}</td><td className={td}>{row.prompt_tokens.toLocaleString('en-US')}</td><td className={td}>{row.completion_tokens.toLocaleString('en-US')}</td>
                <td className={td}>{row.errors.toLocaleString('en-US')}</td><td className={td}>{row.average_ms === null ? '' : `${(row.average_ms / 1000).toFixed(2)} s`}</td><td className={td}>{costText(row.cost_usd, row.unpriced_calls)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="p-8 text-center text-sm text-slate-500">No AI call in this period.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
  return (
    <>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={() => void reload()} />
      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            <Stat label="Total queries" value={data.system.total_queries.toLocaleString('en-US')} note="All time" />
            <Stat label="Documents indexed" value={`${data.system.documents_indexed} / ${data.system.documents}`} note={`${data.system.chunks.toLocaleString('en-US')} passages`} />
            <Stat label="SQL accuracy" value={accuracy ? `${(accuracy.value * 100).toFixed(1)}%` : 'Not measured'} note={accuracy ? `Benchmark of ${accuracy.cases} questions, ${formatDateTime(accuracy.completed_at)}` : 'Run the benchmark to measure it'} />
            <Stat label="AI tokens" value={compact(data.totals.prompt_tokens + data.totals.completion_tokens)} note={ranges.find(([id]) => id === range)![1]} />
            <Stat label="LLM cost" value={costText(data.totals.cost_usd, data.totals.unpriced_calls)} note={data.totals.unpriced_calls ? 'Set prices in System Settings' : undefined} />
          </div>
          <Tabs<RangeName> label="Period" tabs={ranges} value={range} onChange={setRange} />
          {table('By model', 'Model', data.by_model.map(row => ({ key: `${row.module}/${row.provider}/${row.model}`, name: row.model, note: moduleNames[row.module] ?? row.module, row })))}
          {table('By user', 'User', data.by_user.map(row => ({ key: row.username, name: row.username, row })))}
        </>
      )}
    </>
  );
}

export default function AuditLogsPage() {
  const [tab, setTab] = useState<'logs' | 'stats'>('logs');
  return (
    <div className={page}>
      <Tabs<'logs' | 'stats'> label="Audit" tabs={[['logs', 'Audit Logs'], ['stats', 'System Statistics']]} value={tab} onChange={setTab} />
      {tab === 'logs' ? <Logs /> : <Statistics />}
    </div>
  );
}
