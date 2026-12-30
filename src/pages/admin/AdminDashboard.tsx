import { useCallback, useState } from 'react';
import { CheckCircle, MinusCircle, RefreshCw, XCircle } from 'lucide-react';
import DailyChart from '../../components/DailyChart';
import { Badge, Button, card, LoadState, page, Stat, statusTone, Tabs } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { actionName, costText, monitorApi, ranges, sourceApi, type RangeName } from '../../lib/adminApi';
import { compact, formatDateTime } from '../../lib/format';

const percent = (value: number | null) => (value === null ? 'Not measured' : `${(value * 100).toFixed(1)}%`);

export default function AdminDashboard({ onNavigate }: { onNavigate: (page: string) => void }) {
  const [range, setRange] = useState<RangeName>('7d');
  // Loaded separately, so a slow or broken service does not hide the statistics.
  const stats = useLoad(useCallback(() => monitorApi.overview(range), [range]));
  const health = useLoad(monitorApi.health);
  const source = useLoad(sourceApi.get);
  const refresh = () => { void stats.reload(); void health.reload(); void source.reload(); };
  const s = stats.data;
  const period = ranges.find(([id]) => id === range)![1].toLowerCase();
  const down = health.data?.filter(h => h.status === 'down').length ?? 0;

  return (
    <div className={page}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-52"><Tabs<RangeName> label="Period" tabs={ranges} value={range} onChange={setRange} /></div>
        <Button onClick={refresh} disabled={stats.loading || health.loading}><RefreshCw size={13} />Refresh</Button>
      </div>
      <LoadState loading={stats.loading} error={stats.error} hasData={!!s} onRetry={() => void stats.reload()} />
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {s && <Stat label="Total users" value={s.users.total.toLocaleString('en-US')} note={s.users.pending ? `${s.users.pending} waiting for approval` : undefined} />}
        {s && <Stat label="Active users" value={s.users.active.toLocaleString('en-US')} note={`Did something, ${period}`} />}
        <Stat label="Data source" value={source.error ? 'Unknown' : !source.data ? '...' : source.data.connected ? 'Connected' : 'Not connected'} note={source.data?.sources.find(x => x.is_active)?.name} />
        {s && <Stat label="Queries today" value={s.queries_today.toLocaleString('en-US')} note="Text-to-SQL and documents" />}
        {s && <Stat label="AI tokens used" value={compact(s.tokens)} note={`${costText(s.cost_usd, s.unpriced_calls)}, ${period}`} />}
        <Stat label="System health" value={health.error ? 'Unknown' : !health.data ? 'Checking...' : down ? `${down} down` : 'All up'} />
      </div>
      {s && (
        <div className="grid gap-4 lg:grid-cols-3">
          <DailyChart title="Questions per day" rows={s.daily} series={['text_to_sql', 'rag']} names={{ text_to_sql: 'Text-to-SQL', rag: 'Documents (RAG)' }} />
          <DailyChart title="AI tokens per day" rows={s.daily} series={['tokens']} />
          <DailyChart title="Sign-ins per day" rows={s.daily} series={['logins']} names={{ logins: 'Sign-ins' }} />
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-3 items-start">
        <section className={card} aria-labelledby="health-title">
          <h3 id="health-title" className="px-4 py-3 text-sm font-600 text-slate-900 border-b border-slate-100">Services</h3>
          <div className="px-4 pt-3 empty:hidden"><LoadState loading={health.loading} error={health.error} hasData={!!health.data} onRetry={() => void health.reload()} /></div>
          <ul className="divide-y divide-slate-100">
            {health.data?.map(item => (
              <li key={item.name} className="px-4 py-2.5 flex items-center gap-3">
                <span className="flex-1 min-w-0 text-sm text-slate-900">{item.name}<span className="block text-xs text-slate-500 truncate" title={item.detail ?? ''}>{item.detail}{item.detail && item.latency_ms !== null && ', '}{item.latency_ms !== null && `${item.latency_ms} ms`}</span></span>
                <Badge tone={item.status === 'up' ? 'green' : item.status === 'down' ? 'red' : 'gray'}>
                  {item.status === 'up' ? <CheckCircle size={12} /> : item.status === 'down' ? <XCircle size={12} /> : <MinusCircle size={12} />}{{ up: 'Up', down: 'Down', off: 'Not set up' }[item.status]}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
        {s && (
          <section className={`${card} p-4`} aria-labelledby="quality-title">
            <h3 id="quality-title" className="text-sm font-600 text-slate-900 mb-3">Text-to-SQL, {period}</h3>
            <dl className="space-y-2.5 text-sm">
              {[
                ['Questions', s.sql.total.toLocaleString('en-US')], ['Success rate', percent(s.sql.success_rate)],
                ['Self-correction rate', percent(s.sql.self_correction_rate)], ['Corrected automatically', s.sql.corrected.toLocaleString('en-US')],
                ['Failed', s.sql.failed.toLocaleString('en-US')], ['Refused by access rules', s.sql.denied.toLocaleString('en-US')],
                ['Average time', s.sql.average_ms === null ? 'Not measured' : `${(s.sql.average_ms / 1000).toFixed(2)} s`],
              ].map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt className="text-slate-600">{label}</dt><dd className="font-500 text-slate-900 tabular-nums">{value}</dd></div>)}
            </dl>
            <p className="mt-3 text-xs text-slate-500">Success means the query ran. Whether the answer is right is measured by the benchmark.</p>
          </section>
        )}
        {s && (
          <section className={card} aria-labelledby="recent-title">
            <div className="px-4 py-3 flex items-center border-b border-slate-100"><h3 id="recent-title" className="flex-1 text-sm font-600 text-slate-900">Recent activity</h3><button type="button" onClick={() => onNavigate('audit')} className="text-xs text-primary-700 hover:underline">Open audit logs</button></div>
            <ul className="divide-y divide-slate-100">
              {s.recent.map(item => (
                <li key={item.log_id} className="px-4 py-2 flex items-center gap-3">
                  <span className="flex-1 min-w-0 text-sm text-slate-900">{actionName(item.action)}<span className="block text-xs text-slate-500">{item.username ?? 'Unknown'}, {formatDateTime(item.created_at)}</span></span>
                  <Badge tone={statusTone(item.status)}>{item.status.toLowerCase()}</Badge>
                </li>
              ))}
              {!s.recent.length && <li className="p-6 text-center text-xs text-slate-500">No activity yet.</li>}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
